// How far the worn surface really stands off the bones
import { orderOf, place, MOST } from './order.js';
import { H, clamp, lerp } from './avatar.js';
const SNUG =
	/^(body|socks|tights|warmers|legs|legwear|shoes|top|outer|neck|cape|sleeves|gloves|bracers|shoulders|armour|harness|headfur|limbfur|coat)$/; // what lies against the figure
const ARM = /_(UpperArm|LowerArm|Hand|Index|Middle|Ring|Little|Thumb)/;
const TAU = Math.PI * 2;

function points(av) {
	if (av.hullP) return av.hullP;
	const tent = av.J ? bagsOf(av.list, av.J)[0] : null;
	const names = av.skel.bones.map(b => b.name);
	const isArm = names.map(n => ARM.test(n));
	const L = av.list.filter(
		p => p.space !== 'head' && (p.kind === 'skin' || p.kind === 'cloth') && p.idx.length && SNUG.test(p.key),
	);
	let n = 0;
	for (const p of L) n += p.n;
	const X = new Float32Array(n * 3);
	const B = new Uint16Array(n);
	const A = new Float32Array(n);
	const K = new Uint8Array(n);
	const keys = [];
	let q = 0;
	for (const p of L) {
		let k = keys.indexOf(p.key);
		if (k < 0) k = keys.push(p.key) - 1;
		const live = new Uint8Array(p.n);
		for (const v of p.idx) live[v] = 1;
		for (let v = 0; v < p.n; v++) {
			if (!live[v]) continue;
			if (
				tent &&
				p.key === 'cape' &&
				p.pos[v * 3 + 2] < tent.hi[2] + 0.02 &&
				p.pos[v * 3 + 1] > tent.lo[1] - 0.12
			)
				continue;
			let b = 0;
			let w = -1;
			let arm = 0;
			for (let e = v * 4; e < v * 4 + 4; e++) {
				const m = p.sw[e];
				if (!m) continue;
				if (isArm[p.si[e]]) arm += m;
				if (m > w) {
					w = m;
					b = p.si[e];
				}
			}
			X[q * 3] = p.pos[v * 3];
			X[q * 3 + 1] = p.pos[v * 3 + 1];
			X[q * 3 + 2] = p.pos[v * 3 + 2];
			B[q] = b;
			A[q] = arm;
			K[q++] = k;
		}
	}
	const at = new Int32Array(names.length + 1);
	const by = new Int32Array(q);
	for (let i = 0; i < q; i++) at[B[i] + 1]++;
	for (let i = 0; i < names.length; i++) at[i + 1] += at[i];
	const put = at.slice();
	for (let i = 0; i < q; i++) by[put[B[i]]++] = i;
	/* the points of bone b: by[at[b]] to by[at[b + 1]] */ return (av.hullP = {
		n: q,
		X,
		B,
		A,
		K,
		names,
		keys,
		at,
		by,
	});
}
// Radius of a capsule from a to e (rest pose) that holds the given share of the surface around it
export function girth(av, bones, a, e, { share = 0.85, face = null, arms = false, keys = null } = {}) {
	const { X, A, K, names, keys: ks, at, by } = points(av);
	const okK = Uint8Array.from(ks, v => (!keys || keys.test(v) ? 1 : 0));
	const x1 = e[0] - a[0];
	const y1 = e[1] - a[1];
	const z1 = e[2] - a[2];
	const L = x1 * x1 + y1 * y1 + z1 * z1 || 1;
	const r = [];
	for (let b = 0; b < names.length; b++)
		if (at[b] < at[b + 1] && bones.test(names[b]))
			for (let g = at[b]; g < at[b + 1]; g++) {
				const i = by[g];
				if (!okK[K[i]] || (!arms && A[i] > 0.4)) continue;
				const x = X[i * 3] - a[0];
				const y = X[i * 3 + 1] - a[1];
				const z = X[i * 3 + 2] - a[2];
				const t = (x * x1 + y * y1 + z * z1) / L;
				if (t < -0.05 || t > 1.05) continue;
				const q = clamp(t);
				const dx = x - x1 * q;
				const dy = y - y1 * q;
				const dz = z - z1 * q;
				const l = Math.hypot(dx, dy, dz);
				if (face && dx * face[0] + dy * face[1] + dz * face[2] < l * 0.6) continue;
				r.push(l);
			}
	if (r.length < 8) return 0;
	r.sort((p, q) => p - q);
	return r[Math.floor((r.length - 1) * share)];
}

export function outline(av, { h = 0.02, n = 24, keys = null, top = 0 } = {}) {
	const J = av.J;
	const z0 = (J[H('C_Hips')][2] + J[H('C_UpperChest')][2]) / 2;
	const y0 = J[H('L_LowerLeg')][1];
	const y1 = top || J[H('L_UpperArm')][1] + 0.02;
	const R = Math.ceil((y1 - y0) / h) + 1;
	const T = Array.from({ length: R }, () => new Float32Array(n));
	const P = points(av);
	const ok = P.keys.map(q => !keys || keys.test(q));
	for (let i = 0; i < P.n; i++) {
		if (!ok[P.K[i]]) continue;
		const x = P.X[i * 3];
		const y = P.X[i * 3 + 1];
		const z = P.X[i * 3 + 2] - z0;
		if (P.A[i] > 0.35 || y < y0 || y > y1) continue;
		const j = Math.round((y - y0) / h);
		const b = Math.round((Math.atan2(x, z) / TAU + 1) * n) % n;
		const l = Math.hypot(x, z);
		if (l > T[j][b]) T[j][b] = l;
	}
	for (const row of T) {
		const c = row.slice();
		for (let b = 0; b < n; b++)
			if (!c[b])
				for (let k = 1; k < n / 2; k++) {
					const v = Math.max(c[(b + k) % n], c[(b - k + n) % n]);
					if (v) {
						row[b] = v;
						break;
					}
				}
	}
	return {
		y0,
		y1,
		z0,
		at(y, a) {
			const f = clamp((y - y0) / h, 0, R - 1.001);
			const j = Math.floor(f);
			const q = ((((a / TAU) % 1) + 1) % 1) * n;
			const b = Math.floor(q) % n;
			const c = (b + 1) % n;
			const t = q - Math.floor(q);
			return lerp(lerp(T[j][b], T[j][c], t), lerp(T[j + 1][b], T[j + 1][c], t), f - j);
		},
	};
}

// loose surfaces that keep outside the body

export const PUSH_DECL =
	'uniform vec3 pushA[12], pushB[12], pushA0[4], pushB0[4]; uniform mat3 pushQ[4]; uniform float pushZ, pushF;';
export const PUSH_OUT =
	'uniform vec4 bagC, bagX, bagY, bagO; vec3 pushOut(vec3 at, float w, float over) { vec3 p = at; for (int i = 4; i < 10; i++) { float r = PR(i).x; if (r <= 0.) continue; vec3 ab = PB(i) - PA(i), q = p - PA(i); q -= ab * clamp(dot(q, ab) / max(dot(ab, ab), 1e-6), 0., 1.); r = (r + w) * pushZ; float l = length(q); if (l < r && l > 1e-5) p += q / l * (r - l); } if (over * bagC.w > 0.) { vec3 q = p - bagC.xyz; float s = pushZ, v = dot(q, bagY.xyz), f = (1. - smoothstep(bagX.w + .008 * s, bagX.w + .045 * s, abs(dot(q, bagX.xyz)))) * (1. - smoothstep(bagY.w - .020 * s, bagY.w + .055 * s, v)) * smoothstep(-bagY.w - .10 * s, -bagY.w, v); p += bagO.xyz * max(mix(-.22 * s, bagO.w + .010 * s, f) - dot(q, bagO.xyz), 0.); } return p - at; }';
export const PUSH_LOCK =
	'\n#define PSK(v) ((modelMatrix * (bindMatrixInverse * (boneMatX * (bindMatrix * vec4(v, 1.)) * skinWeight.x + boneMatY * (bindMatrix * vec4(v, 1.)) * skinWeight.y + boneMatZ * (bindMatrix * vec4(v, 1.)) * skinWeight.z + boneMatW * (bindMatrix * vec4(v, 1.)) * skinWeight.w))).xyz)\n if (PM.w > 0.) { float ov = step(1., PM.w), tw = PM.w - ov; vec3 c0 = PSK(PM.xyz), d = pushOut(c0, tw - pushP, ov), e; float ld = length(d); if (PU.w > 0.) { e = pushOut(PSK(PU.xyz), PU.w - 10., ov); if (length(e) > ld) d = mix(d, e, .75); } if (PV.w > 0.) { e = pushOut(PSK(PV.xyz), PV.w - 10., ov); if (length(e) > length(d)) d = mix(d, e, .5); } if (PD.w > 0.) { e = pushOut(PSK(PD.xyz), PD.w - 10., ov); if (length(e) > length(d)) d = mix(d, e, .4); } d += pushOut(c0 + d, tw - pushP, ov); mat3 m3 = mat3(modelMatrix); transformed += transpose(m3) * d / dot(m3[0], m3[0]); }\n';
export const PUSH_N = 12;
export const PUSH_VERT =
	' if (PM.w <= 0.) { vec3 ml = transformed; vec3 pN = mat3(modelMatrix) * objectNormal, pw = (modelMatrix * vec4(ml, 1.)).xyz, p0 = pw; for (int i = 0; i < 12; i++) { vec4 k = PR(i); if (k.x + k.w <= 0.) continue; bool hand = k.y > 50.; if (hand) k.y -= 100.; bool own = k.x > 12., brief = k.x > 28.; if (brief) k -= 16.; if (own) k -= 16.; bool hangs = k.x > 4.; if (hangs) k -= 8.; vec3 ab = PB(i) - PA(i), q = pw - PA(i); float t = clamp(dot(q, ab) / max(dot(ab, ab), 1e-6), 0., 1.), x = t * 3., r = x < 1. ? mix(k.x, k.y, x) : x < 2. ? mix(k.y, k.z, x - 1.) : mix(k.z, k.w, x - 2.); q -= ab * t;\n  if (i < 4) { vec3 a0 = pushB0[i] - pushA0[i], q0 = position - pushA0[i]; float t0 = dot(q0, a0) / dot(a0, a0); q0 -= a0 * clamp(t0, 0., 1.); float l0 = max(length(q0), 1e-4); vec3 ax = normalize(ab), e = pushQ[i] * (q0 / l0); e -= ax * dot(e, ax); float ok = (hangs ? smoothstep(-.2, .2, q0.z / l0) : 1.) * smoothstep(.7, .95, length(e)) * smoothstep(.02, .16, t0); e = normalize(e + 1e-6); r = min(r, l0 * .99); if (dot(normal, q0) < 0.) r -= .0045; r = max(r, .001) * pushZ; if (own) { float f = 1. - smoothstep(-.75, -.35, min(normalize(PB(0) - PA(0)).y, normalize(PB(1) - PA(1)).y)); r *= brief ? mix(f, 1., smoothstep(.1, .6, q0.x * sign(pushA0[i].x) / l0)) : f; } else if (pushF > 0. && !hangs) r *= 1. - pushF * smoothstep(-.75, -.35, min(normalize(PB(0) - PA(0)).y, normalize(PB(1) - PA(1)).y)) * (1. - smoothstep(-.9, -.6, max(normalize(PB(2) - PA(2)).y, normalize(PB(3) - PA(3)).y))) * (1. - smoothstep(.1, .6, q0.x * sign(pushA0[i].x) / l0)); float a = dot(q, e), b = length(q - e * a), l = length(q); vec3 g = q; if (a < .5 * r && b < 1.5 * r) g += e * max(sqrt(max(r * r - b * b, 0.)) - a, 0.) * ok * smoothstep(-2.4 * r, -1.2 * r, a) * (1. - smoothstep(r, 1.5 * r, b)) * (1. - smoothstep(0., .5 * r, a)); l = length(g); if (l < r && l > 1e-5) g *= r / l; pw += g - q; }\n  else if (hand) { vec3 o = PA(i) + ab * t - .5 * (PA(5) + PB(5)); o.y = 0.; vec3 e = o / max(length(o), 1e-4); r -= pushP; if (dot(pN, e) < 0.) r -= .0045; r *= pushZ; float a = dot(q, e), b = length(q - e * a); if (a < r && b < 1.7 * r) pw += e * max(sqrt(max(r * r - b * b, 0.)) - a, 0.) * smoothstep(-3.2 * r, -1.8 * r, a) * (1. - smoothstep(.9 * r, 1.7 * r, b)); }\n  else { r -= pushP; if (dot(pN, q) < 0.) r -= .0045; r *= pushZ; float l = length(q); if (l < r && l > 1e-5) pw += q / l * (r - l); } }\n  mat3 m3 = mat3(modelMatrix); transformed += transpose(m3) * (pw - p0) / dot(m3[0], m3[0]); }';
const LEG = [
	['L_UpperLeg', 'L_LowerLeg'],
	['R_UpperLeg', 'R_LowerLeg'],
	['L_LowerLeg', 'L_Foot'],
	['R_LowerLeg', 'R_Foot'],
];
const isSkirt = p => p.key === 'legs' && !!p.addBones?.length;
const mid = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const away = (p, a, b) => {
	const x = b[0] - a[0];
	const y = b[1] - a[1];
	const z = b[2] - a[2];
	const t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y + (p[2] - a[2]) * z) / (x * x + y * y + z * z || 1));
	return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t, p[2] - a[2] - z * t);
};
// 'legs', 'body' or nothing: what this part has to stay outside of
export const PUSH = { locks: 1, bags: 1 };
export const whole = p => p.kind === 'hair' && p.keep === 0 && PUSH.locks === 1;
export const loose = (av, p) => {
	if (p.keep === 0 && (p.kind !== 'hair' || !PUSH.locks)) return '';
	if (p.kind === 'hair') return 'body';
	if (p.key === 'cape' && p.kind === 'cloth' && p.space !== 'head') return 'all';
	if (
		p.kind !== 'cloth' ||
		p.space === 'head' ||
		!(p.loose || /^(top|outer|cape|neck)$/.test(p.key) || isSkirt(p))
	)
		return '';
	const y =
		av.J[H('L_UpperLeg')][1] +
		(/^(top|outer)$/.test(p.key) &&
		!av.list.some(
			q =>
				isSkirt(q) ||
				(q.kind === 'cloth' &&
					q.space !== 'head' &&
					(q.key === 'cape' || (q.key === 'outer' && p.key === 'top'))),
		)
			? (0.16 * av.J[H('C_Head')][1]) / 1.32
			: 0.03);
	for (const i of p.idx) if (p.pos[i * 3 + 1] < y) return 'legs';
	return '';
};
// Capsules in the rest pose: [joint, from, to, size at four places with clothes, the same without]
export function capsules(av, what, p) {
	if (what === 'all') {
		const l = capsules(av, 'legs', p);
		const b = capsules(av, 'body', p);
		const c = Array.from({ length: PUSH_N }, (_, i) => l[i] || b[i]);
		if (p.over)
			['L', 'R'].forEach((s, i) => {
				const w = av.J[H(s + '_Hand')];
				const f = av.J[H(s + '_Middle3')] || av.J[H(s + '_Middle2')];
				const o = av.J[H(s + '_LowerArm')];
				if (c[10 + i] || !w || !o) return;
				const d = w.map((v, e) => v - o[e]);
				const n = Math.hypot(...d) || 1;
				const L = f ? Math.hypot(...w.map((v, e) => f[e] - v)) + (0.022 * n) / 0.22 : (0.17 * n) / 0.22;
				const tip = w.map((v, e) => v + (d[e] / n) * L);
				const r =
					Math.min(
						0.056,
						girth(av, new RegExp(s + '_(Hand|Index|Middle|Ring|Little|Thumb)'), w, tip, {
							arms: true,
							share: 0.92,
							keys: /^(body|gloves)$/,
						}),
					) + 0.006;
				if (r > 0.012) {
					const th = Math.max(
						r,
						Math.min(
							0.118,
							girth(av, new RegExp(s + '_Thumb'), w, tip, {
								arms: true,
								share: 0.99,
								keys: /^(body|gloves)$/,
							}) + 0.01,
						),
					);
					/* the thumb stands further out */ c[10 + i] = [s + '_Hand', w, tip, [r, th + 100, th, r], r];
				}
			});
		return Object.assign(c, { hangs: 1 });
	}
	const J = n => av.J[H(n)];
	const out = [];
	if (what === 'legs') {
		const skirt = av.list.some(isSkirt);
		const keys =
			p.key === 'legs' || skirt ? /^(body|tights|warmers|socks)$/ : /^(body|legs|tights|warmers|socks)$/;
		const dress = q => q.key === 'top' && !!q.addBones?.length;
		const lay = { top: 1, outer: 2, cape: 3, neck: 3 }[p.key] || (p.loose ? 3 : 0);
		const fat =
			(skirt && p.key !== 'legs' ? 0.016 : 0) +
			(p.key !== 'legs' && p.key !== 'top' && av.list.some(dress) ? 0.012 : 0);
		for (const [a, b] of LEG) {
			const A = J(a);
			const B = J(b);
			if (a[0] === 'R') {
				out.push([a, A, B, out[out.length - 1][3]]);
				continue;
			}
			let last = 0;
			out.push([
				a,
				A,
				B,
				[0, 1 / 3, 2 / 3, 1].map(t => {
					const r = girth(
						av,
						new RegExp(a + '$'),
						mid(A, B, Math.max(0, t - 0.17)),
						mid(A, B, Math.min(1, t + 0.17)),
						{ share: 0.96, keys },
					);
					last = Math.min(r || last, 0.16);
					return last ? last + 0.006 + lay * 0.003 + fat : 0;
				}),
			]);
		}
		const low = p.pos.reduce((m, v, i) => (i % 3 === 1 && v < m ? v : m), 9);
		if (low < J('L_LowerLeg')[1] * 0.6)
			['L', 'R'].forEach((s, i) => {
				const A = J(s + '_Foot');
				const B = J(s + '_ToeBase');
				const a = [A[0], A[1] * 0.55, A[2] - 0.02];
				const b = [B[0], A[1] * 0.45, B[2] + 0.03];
				const r =
					Math.min(
						0.09,
						girth(av, new RegExp(s + '_(Foot|ToeBase)$'), a, b, { share: 0.9, keys: /^(body|shoes)$/ }),
					) + 0.008;
				out[10 + i] = [s + '_Foot', a, b, [r, r, r, r], r];
			});
		{
			const hip = J('L_UpperLeg')[1];
			const knee = J('L_LowerLeg')[1];
			let low = 9;
			for (const v of used(p)) low = Math.min(low, p.pos[v * 3 + 1]);
			out.own =
				p.kind === 'cloth' &&
				(av.sheets || []).some(q => q.key === p.key) &&
				(hip - low > 1.25 * (hip - knee) ? 1 : hip - low < 0.45 * (hip - knee) ? 2 : 0);
		}
		return out;
	} // hems near the floor clear the shoes too
	const C = J('C_UpperChest');
	const h = J('C_Hips');
	const cloth = p.kind !== 'hair';
	const on = cloth ? /^(?!cape|neck|tail|wings)/ : null;
	const body = cloth ? on : /^body$/;
	const slab = (n, a, e, bones) => {
		const of = (z, keys = on) => girth(av, bones, a, e, { share: 0.92, face: [0, 0, z], keys });
		const f = of(1);
		const k = of(-1);
		const k0 = of(-1, body) || k * 0.85;
		const d = (f - k) / 2;
		const r = (f + k) / 2 + 0.004;
		return [
			n,
			[a[0], a[1], a[2] + d],
			[e[0], e[1], e[2] + d],
			[r, r, r, r],
			Math.min(r, r - Math.max(0, k - k0)),
		];
	};
	const round = (n, a, e, bones, cap) => {
		const r = Math.min(cap, girth(av, bones, a, e, { share: 0.85, arms: true, keys: on }) + 0.004);
		const r0 = Math.min(r, girth(av, bones, a, e, { share: 0.85, arms: true, keys: body }) || r);
		return [n, a, e, [r, r, r, r], r0];
	};
	for (let i = 0; i < 4; i++) out.push(null);
	out.push(
		slab(
			'C_UpperChest',
			[C[0] - 0.055, C[1] + 0.03, C[2]],
			[C[0] + 0.055, C[1] + 0.03, C[2]],
			/_(UpperChest|Chest)$/,
		),
		slab('C_Hips', [h[0], h[1] + 0.02, h[2]], [h[0], lerp(h[1], C[1], 0.8), h[2]], /_(Hips|Spine|Chest)$/),
	);
	for (const s of ['L', 'R'])
		out.push(
			round(s + '_Shoulder', J(s + '_Shoulder'), J(s + '_UpperArm'), new RegExp(s + '_Shoulder$'), 0.085),
		);
	for (const s of ['L', 'R'])
		out.push(
			round(
				s + '_UpperArm',
				J(s + '_UpperArm'),
				mid(J(s + '_UpperArm'), J(s + '_LowerArm'), cloth ? 1 : 0.45),
				new RegExp(s + '_UpperArm$'),
				0.085,
			),
		);
	return out;
}
// How deep inside the body each point was modelled: it keeps that much
export function rooms(caps, pos) {
	const n = pos.length / 3;
	const I = new Float32Array(n);
	const v = [0, 0, 0];
	for (let i = 0; i < n; i++) {
		v[0] = pos[i * 3];
		v[1] = pos[i * 3 + 1];
		v[2] = pos[i * 3 + 2];
		for (let k = 4; k < caps.length; k++) {
			const c = caps[k];
			if (c) I[i] = Math.max(I[i], c[4] - away(v, c[1], c[2]));
		}
	}
	return I;
}
// For hair built in locks
export function locks(p, caps, bag = null) {
	const n = p.n;
	const M = new Float32Array(n * 4);
	const I = new Float32Array(n).fill(9);
	const U = new Float32Array(n * 4);
	const V = new Float32Array(n * 4);
	const D = new Float32Array(n * 4);
	const L = new Map();
	const X = p.pos;
	const add = (lock, j, l) => {
		let q = L.get(lock);
		if (!q) L.set(lock, (q = []));
		q.push({ j, l });
	};
	for (let i = 0; i < n; i++) M[i * 4 + 3] = -1;
	if (p.rows?.length)
		p.rows.forEach(([A, nv, nu, B, ni], r) => {
			for (let j = 0; j <= nv; j++) {
				const l = [];
				for (const [a, m] of ni > 0
					? [
							[A, nu],
							[B, ni],
						]
					: [[A, nu]])
					for (let k = 0; k <= m; k++) {
						const i = a + j * (m + 1) + k;
						if (i < n) l.push(i);
					}
				if (l.length) add(r, j, l);
			}
		});
	else {
		const S = new Map();
		for (let i = 0; i < n; i++) {
			const y = p.uv[i * 2 + 1];
			const f = Math.floor(y);
			const k = f * 4096 + Math.round((y - f) * 2000);
			let q = S.get(k);
			if (!q) S.set(k, (q = [f, y - f, []]));
			q[2].push(i);
		}
		for (const [f, t, l] of S.values()) add(f, t, l);
	}
	for (const Q of L.values()) {
		Q.sort((x, y) => x.j - y.j);
		for (const s of Q) {
			const m = (s.m = [0, 0, 0]);
			for (const i of s.l) for (let c = 0; c < 3; c++) m[c] += X[i * 3 + c] / s.l.length;
			let far = 0;
			let dir = null;
			const d = s.l.map(i => [X[i * 3] - m[0], X[i * 3 + 1] - m[1], X[i * 3 + 2] - m[2]]);
			for (const e of d) {
				const l = Math.hypot(...e);
				if (l > far) {
					far = l;
					dir = e.map(x => x / l);
				}
			}
			let th = 0;
			if (dir)
				for (const e of d) {
					const a = e[0] * dir[0] + e[1] * dir[1] + e[2] * dir[2];
					th = Math.max(th, Math.hypot(e[0] - dir[0] * a, e[1] - dir[1] * a, e[2] - dir[2] * a));
				}
			s.th = clamp(th, 0.002, 0.03);
			s.room = 0;
			for (let k = 4; k < 10; k++) {
				const c = caps[k];
				if (c) s.room = Math.max(s.room, c[3][0] + s.th - away(m, c[1], c[2]));
			}
		}
		const over =
			bag &&
			Q.some(
				s =>
					s.m[2] < bag.lo[2] &&
					s.m[1] < bag.hi[1] &&
					s.m[1] > bag.lo[1] &&
					s.m[0] > bag.lo[0] - 0.02 &&
					s.m[0] < bag.hi[0] + 0.02,
			)
				? 1
				: 0; // lies over the bag as modelled
		const near = (i, way, far) => {
			let l = 0;
			let j = i;
			while (Q[j + way]) {
				const a = Q[j].m;
				const b = Q[j + way].m;
				l += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
				j += way;
				if (l >= far) return Q[j];
			}
			return null;
		};
		const set = (O, i, q) => {
			if (!q) return;
			O[i * 4] = q.m[0];
			O[i * 4 + 1] = q.m[1];
			O[i * 4 + 2] = q.m[2];
			O[i * 4 + 3] = q.th - q.room + 10;
		};
		Q.forEach((s, i) => {
			const u = near(i, -1, 0.03);
			const v = near(i, -1, 0.075);
			const d = near(i, 1, 0.03);
			for (const x of s.l) {
				M[x * 4] = s.m[0];
				M[x * 4 + 1] = s.m[1];
				M[x * 4 + 2] = s.m[2];
				M[x * 4 + 3] = s.th + over;
				I[x] = s.room;
				set(U, x, u);
				set(V, x, v);
				set(D, x, d);
			}
		});
	}
	return { M, I, U, V, D };
}
export class Keep {
	constructor(av) {
		this.av = av;
		this.V = av.root.position.constructor;
		this.A = Array.from({ length: PUSH_N }, () => new this.V());
		this.B = Array.from({ length: PUSH_N }, () => new this.V());
		this.z = { value: 1 };
		this.at = [];
		this.uA = { value: this.A };
		this.uB = { value: this.B };
		const p = n => new this.V(...av.J[H(n)]);
		this.A0 = { value: LEG.map(q => p(q[0])) };
		this.B0 = { value: LEG.map(q => p(q[1])) };
		this.Q = { value: new Float32Array(36) };
		this.legs = LEG.map(q => av.bones[H(q[0])]);
		const bag = (this.bag = PUSH.bags ? bagsOf(av.list, av.J)[0] || null : null);
		this.bagU = ['bagC', 'bagX', 'bagY', 'bagO'].map(() => ({ value: new Float32Array(4) }));
		if (bag) {
			const b = H('C_Chest');
			this.bagB = av.bones[b];
			this.bagAt = new this.V(...[0, 1, 2].map(i => (bag.lo[i] + bag.hi[i]) / 2 - av.J[b][i]));
			this.bagS = [0, 1, 2].map(i => (bag.hi[i] - bag.lo[i]) / 2);
		}
		this.all = {
			bagC: this.bagU[0],
			bagX: this.bagU[1],
			bagY: this.bagU[2],
			bagO: this.bagU[3],
			pushA: this.uA,
			pushB: this.uB,
			pushZ: this.z,
			pushA0: this.A0,
			pushB0: this.B0,
			pushQ: this.Q,
		};
	}
	add(caps) {
		caps.forEach((c, i) => {
			if (!c || this.at[i]) return;
			const j = this.av.J[H(c[0])];
			const f = p => new this.V(p[0] - j[0], p[1] - j[1], p[2] - j[2]);
			this.at[i] = [this.av.bones[H(c[0])], f(c[1]), f(c[2])];
		});
	}
	update() {
		const e = this.av.root.matrixWorld.elements;
		this.z.value = Math.hypot(e[0], e[1], e[2]);
		this.legs.forEach((b, i) => {
			const m = b.matrixWorld.elements;
			const s = Math.hypot(m[0], m[1], m[2]) || 1;
			for (let c = 0; c < 3; c++)
				for (let r = 0; r < 3; r++) this.Q.value[i * 9 + c * 3 + r] = m[c * 4 + r] / s;
		});
		this.at.forEach((q, i) => {
			if (!q) return;
			this.A[i].copy(q[1]).applyMatrix4(q[0].matrixWorld);
			this.B[i].copy(q[2]).applyMatrix4(q[0].matrixWorld);
		});
		if (this.bagB) {
			const m = this.bagB.matrixWorld.elements;
			const z = this.z.value;
			const [C, X, Y, O] = this.bagU.map(u => u.value);
			const c = (this.bagV ||= new this.V()).copy(this.bagAt).applyMatrix4(this.bagB.matrixWorld);
			const S = this.bagS;
			for (let i = 0; i < 3; i++) {
				X[i] = m[i] / z;
				Y[i] = m[4 + i] / z;
				O[i] = -m[8 + i] / z;
			}
			C[0] = c.x;
			C[1] = c.y;
			C[2] = c.z;
			C[3] = 1;
			X[3] = S[0] * z;
			Y[3] = S[1] * z;
			O[3] = S[2] * z;
		}
	}
}
// The four radii of every capsule
export const sizes = caps =>
	Array.from({ length: PUSH_N }, (_, i) => {
		const r = caps[i]?.[3] || [0, 0, 0, 0];
		return i < 4 && r[0] && (caps.hangs || caps.own)
			? r.map(v => v + (caps.hangs ? 8 : caps.own === 2 ? 32 : 16))
			: r;
	});

const givesWay = (av, dress, skirt) => {
	const h = Math.abs(av.J[H('L_UpperLeg')][0]);
	const r = av.thigh / h;
	if (!(r > 0)) return 0;
	const t = dress ? clamp((0.99 - r) / 0.06) : clamp((0.905 - r) / 0.03);
	const f = (dress ? 0.16 : 0.13) * t * t * (3 - 2 * t);
	return dress ? Math.max(0.06, f) : skirt ? Math.max(0.04 * clamp((0.99 - r) / 0.04), f) : f;
};
export function keepOut(hero, mesh, parts) {
	const av = hero.av;
	const p = parts.find(q => loose(av, q));
	if (!p || (mesh.material.transparent && p.kind !== 'hair')) return;
	const what = loose(av, p);
	const caps = capsules(av, what, p);
	const K = (hero.keep ||= new Keep(av));
	const P = mesh.geometry.attributes.position;
	const A = P.constructor;
	K.add(caps);
	const mid = parts.some(whole);
	const room = rooms(caps, P.array);
	if (p.over && p.over.length === room.length) for (let i = 0; i < room.length; i++) room[i] -= p.over[i];
	if (mid) {
		const T = { M: 0, U: 0, V: 0, D: 0 };
		for (const k in T) T[k] = new Float32Array(P.count * 4);
		let at = 0;
		for (const q of parts) {
			if (whole(q)) {
				const l = locks(q, caps, K.bag);
				for (const k in T) T[k].set(l[k], at * 4);
				room.set(l.I, at);
			}
			at += q.n;
		}
		for (const k in T) mesh.geometry.setAttribute('push' + k, new A(T[k], 4));
	}
	mesh.geometry.setAttribute('pushP', new A(room, 1));
	pushes(
		mesh.material,
		{
			...K.all,
			pushF: {
				value:
					what === 'legs' && (p.key === 'legs' || (p.key === 'top' && p.addBones?.length))
						? givesWay(av, p.key === 'top', p.key === 'legs')
						: 0,
			},
			pushR: { value: Float32Array.from(sizes(caps).flat()) },
		},
		mid,
	);
}
// The addition to the shader, on its own so that warm.js can start on it before the garment is there
const range = (re, need = 1, d = [-0.75, -0.35]) => {
	const m = re.exec(PUSH_VERT);
	if (!m && need)
		console.error('z/hull.js: pushAt no longer knows the rule PUSH_VERT, things on pushed cloth will be off');
	return m ? [+m[1], +m[2]] : d;
};
const FADE = range(/smoothstep\((-?[\d.]+), (-?[\d.]+), min\(normalize\(PB\(0\)/);
const SIDE = range(/smoothstep\((-?[\d.]+), (-?[\d.]+), q0\.x \* sign/);
const SHIN = range(
	/smoothstep\((-?[\d.]+), (-?[\d.]+), max\(normalize\(PB\(2\)/,
	/pushF/.test(PUSH_VERT),
	[-0.9, -0.6],
);
// The numbers of this moment, the same for every point: read them once per frame
export const pushNow = U => {
	const V = p => [p.x, p.y, p.z];
	return {
		ready: 1,
		R: U.pushR.value,
		z: U.pushZ.value,
		Q: U.pushQ.value,
		A: U.pushA.value.map(V),
		B: U.pushB.value.map(V),
		A0: U.pushA0.value.map(V),
		B0: U.pushB0.value.map(V),
		F: U.pushF?.value || 0,
	};
};

const unit1 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const step1 = (a, b, x) => {
	const t = unit1((x - a) / (b - a));
	return t * t * (3 - 2 * t);
};
export function pushAt(U, pw, pN, pos, nor, room) {
	const W = U.ready ? U : pushNow(U);
	const { R, z, Q } = W;
	let X = pw[0];
	let Y = pw[1];
	let Z = pw[2];
	if (W.fade === undefined) {
		const down = i => {
			const a = W.A[i];
			const b = W.B[i];
			const x = b[0] - a[0];
			const y = b[1] - a[1];
			const c = b[2] - a[2];
			return y / (Math.sqrt(x * x + y * y + c * c) || 1);
		};
		W.fade = 1 - step1(FADE[0], FADE[1], Math.min(down(0), down(1)));
		W.chair =
			W.F > 0
				? W.F * (1 - W.fade) * (1 - step1(SHIN[0], SHIN[1], Math.max(down(2), down(3))))
				: 0; /* wide hips and slim thighs, on a chair */
	}
	for (let i = 0; i < PUSH_N; i++) {
		let k0 = R[i * 4];
		let k1 = R[i * 4 + 1];
		let k2 = R[i * 4 + 2];
		let k3 = R[i * 4 + 3];
		if (k0 + k3 <= 0) continue;
		const own = k0 > 12;
		const brief = k0 > 28;
		let off = (brief ? 16 : 0) + (own ? 16 : 0);
		const hangs = k0 - off > 4;
		if (hangs) off += 8;
		k0 -= off;
		k1 -= off;
		k2 -= off;
		k3 -= off;
		const a = W.A[i];
		const b = W.B[i];
		const bx = b[0] - a[0];
		const by = b[1] - a[1];
		const bz = b[2] - a[2];
		const bb = bx * bx + by * by + bz * bz;
		let qx = X - a[0];
		let qy = Y - a[1];
		let qz = Z - a[2];
		const t = unit1((qx * bx + qy * by + qz * bz) / Math.max(bb, 1e-6));
		const x = t * 3;
		let r = x < 1 ? k0 + (k1 - k0) * x : x < 2 ? k1 + (k2 - k1) * (x - 1) : k2 + (k3 - k2) * (x - 2);
		qx -= bx * t;
		qy -= by * t;
		qz -= bz * t;
		if (i < 4) {
			const j = W.A0[i];
			const g = W.B0[i];
			const ax = g[0] - j[0];
			const ay = g[1] - j[1];
			const az = g[2] - j[2];
			let ux = pos[0] - j[0];
			let uy = pos[1] - j[1];
			let uz = pos[2] - j[2];
			const t0 = (ux * ax + uy * ay + uz * az) / (ax * ax + ay * ay + az * az);
			const tc = unit1(t0);
			ux -= ax * tc;
			uy -= ay * tc;
			uz -= az * tc;
			const l0 = Math.max(Math.sqrt(ux * ux + uy * uy + uz * uz), 1e-4);
			const facing = nor[0] * ux + nor[1] * uy + nor[2] * uz;
			const vx = ux / l0;
			const vy = uy / l0;
			const vz = uz / l0;
			const o = i * 9;
			const bl = Math.sqrt(bb) || 1;
			const cx = bx / bl;
			const cy = by / bl;
			const cz = bz / bl;
			let ex = Q[o] * vx + Q[o + 3] * vy + Q[o + 6] * vz;
			let ey = Q[o + 1] * vx + Q[o + 4] * vy + Q[o + 7] * vz;
			let ez = Q[o + 2] * vx + Q[o + 5] * vy + Q[o + 8] * vz;
			const d = ex * cx + ey * cy + ez * cz;
			ex -= cx * d;
			ey -= cy * d;
			ez -= cz * d;
			const el = Math.sqrt(ex * ex + ey * ey + ez * ez);
			const ok = (hangs ? step1(-0.2, 0.2, vz) : 1) * step1(0.7, 0.95, el) * step1(0.02, 0.16, t0);
			ex += 1e-6;
			ey += 1e-6;
			ez += 1e-6;
			const en = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
			ex /= en;
			ey /= en;
			ez /= en;
			r = Math.min(r, l0 * 0.99);
			if (facing < 0) r -= 0.0045;
			r = Math.max(r, 0.001) * z;
			if (own) r *= brief ? W.fade + (1 - W.fade) * step1(SIDE[0], SIDE[1], vx * Math.sign(j[0])) : W.fade;
			else if (W.chair && !hangs) r *= 1 - W.chair * (1 - step1(SIDE[0], SIDE[1], vx * Math.sign(j[0])));
			const s = qx * ex + qy * ey + qz * ez;
			const mx = qx - ex * s;
			const my = qy - ey * s;
			const mz = qz - ez * s;
			const m = Math.sqrt(mx * mx + my * my + mz * mz);
			let gx = qx;
			let gy = qy;
			let gz = qz;
			if (s < 0.5 * r && m < 1.5 * r) {
				const f =
					Math.max(Math.sqrt(Math.max(r * r - m * m, 0)) - s, 0) *
					ok *
					step1(-2.4 * r, -1.2 * r, s) *
					(1 - step1(r, 1.5 * r, m)) *
					(1 - step1(0, 0.5 * r, s));
				gx += ex * f;
				gy += ey * f;
				gz += ez * f;
			}
			const l = Math.sqrt(gx * gx + gy * gy + gz * gz);
			if (l < r && l > 1e-5) {
				gx *= r / l;
				gy *= r / l;
				gz *= r / l;
			}
			X += gx - qx;
			Y += gy - qy;
			Z += gz - qz;
		} else {
			r -= room;
			if (pN[0] * qx + pN[1] * qy + pN[2] * qz < 0) r -= 0.0045;
			r *= z;
			const l = Math.sqrt(qx * qx + qy * qy + qz * qz);
			if (l < r && l > 1e-5) {
				const f = (r - l) / l;
				X += qx * f;
				Y += qy * f;
				Z += qz * f;
			}
		}
	}
	return [X - pw[0], Y - pw[1], Z - pw[2]];
}
export function pushes(m, u, mid) {
	if (!mid) m.userData.push = u;
	/* for pushAt */ const f = m.onBeforeCompile;
	const k = m.customProgramCacheKey;
	m.onBeforeCompile = (s, r) => {
		f.call(m, s, r);
		Object.assign(s.uniforms, u);
		s.vertexShader = s.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\n' +
					(mid
						? 'attribute vec4 pushM, pushU, pushV, pushD;\n#define PM pushM\n#define PU pushU\n#define PV pushV\n#define PD pushD\n'
						: '#define PM vec4(0.)\n') +
					'attribute float pushP; uniform vec4 pushR[12]; ' +
					PUSH_DECL +
					'\n#define PA(i) pushA[i]\n#define PB(i) pushB[i]\n#define PR(i) pushR[i]\n' +
					(mid ? PUSH_OUT : ''),
			)
			.replace(
				'#include <project_vertex>',
				(mid ? PUSH_LOCK : '') + PUSH_VERT + '\n#include <project_vertex>',
			);
	};
	m.customProgramCacheKey = () => k.call(m) + (mid ? 'keeplocks' : 'keep');
}

// colliders the size of what is worn Springs' own capsules fit a bare average body
export function fitColliders(S, av) {
	if (!av.list?.some(p => p.kind === 'skin') || !av.skel || !av.bones[H('C_UpperChest')]) return;
	tailSizes(av);
	const at = n => av.J[H(n)];
	const b = n => av.bones[H(n)];
	const V = av.root.position.constructor;
	const B = S.balls;
	const near = (q, re) => B.find(x => x.b === q && (!re || re(x)));
	const v = p => new V(...p);
	const slab = (q, bones) => {
		if (!q) return;
		const a = q.ra.toArray();
		const e = q.re.toArray();
		const of = z => girth(av, bones, a, e, { share: 0.9, face: [0, 0, z] });
		const f = of(1);
		const k = of(-1);
		if (!f || !k) return;
		const d = (f - k) / 2;
		const r0 = q.r;
		for (const p of [q.a, q.e, q.ra, q.re]) p.z += d;
		q.r = (f + k) / 2;
		q.fat = clamp(q.r - r0, 0, 0.05);
	};
	const round = (q, bones, share, cap, o) => {
		if (!q) return;
		const r = girth(av, bones, q.ra.toArray(), q.re.toArray(), { share, ...o });
		if (r) {
			const r0 = q.r;
			q.r = Math.min(cap, r);
			q.fat = clamp(q.r - r0, 0, 0.04);
		}
	};
	slab(near(b('C_UpperChest')), /_(UpperChest|Chest)$/);
	slab(near(b('C_Hips')), /_(Hips|Spine|Chest)$/);
	round(near(b('C_Neck')), /_(Neck|UpperChest)$/, 0.6, 0.085);
	for (const s of ['L', 'R']) {
		round(near(b(s + '_UpperArm')), new RegExp(s + '_UpperArm$'), 0.8, 0.085, { arms: true });
		round(near(b(s + '_UpperLeg')), new RegExp(s + '_UpperLeg$'), 0.85, 0.13);
		round(near(b(s + '_LowerLeg')), new RegExp(s + '_LowerLeg$'), 0.85, 0.12);
	}
	const more = (n, a, e, r, to) => {
		const o = b(n);
		if (!o) return;
		const p = v(at(n));
		B.push({
			b: o,
			a: v(a),
			e: v(e),
			r,
			to,
			ra: p.clone().add(v(a)),
			re: p.clone().add(v(e)),
			wa: v([0, 0, 0]),
			we: v([0, 0, 0]),
			na: v([0, 0, 0]),
			ne: v([0, 0, 0]),
			la: v([0, 0, 0]),
			le: v([0, 0, 0]),
			known: false,
		});
	};
	if (!B.some(q => q.tails)) {
		for (const s of ['L', 'R']) {
			const m = s === 'L' ? 1 : -1;
			const w = at(s + '_Hand')[0] - at(s + '_LowerArm')[0];
			const f = at(s + '_Foot');
			const t = at(s + '_ToeBase');
			more(
				s + '_Foot',
				[0, -0.03, -0.03],
				[t[0] - f[0], t[1] - f[1] + 0.02, t[2] - f[2] + 0.04],
				0.06,
				'tail',
			);
			more(s + '_LowerArm', [0, 0, 0], [w, 0, 0], 0.045, 'tail');
			more(s + '_Hand', [0, 0, 0], [m * 0.1, 0, 0], 0.04, 'tail');
		}
		B[B.length - 1].tails = true;
	}
	for (const c of S.chains) {
		if (!c.hit.length) continue;
		const p = v(av.J[c.id]).add(c.dir.clone().multiplyScalar(c.len));
		const spec = c.tail && av.springs.find(s => s.key === 'tail' || /tail/.test(s.what || ''));
		const th = c.tail
			? (spec?.thick?.[c.depth] ?? 0.03)
			: (c.hit.th ??= Math.min(...c.hit.map(([q, r]) => r - (q.r0 ?? q.r))));
		const kinds = c.tail ? /legs|tail/ : null;
		const list = c.tail ? B.filter(q => kinds.test(q.to)) : c.hit.map(h => h[0]);
		c.hit = list.map(q => {
			const ab = q.re.clone().sub(q.ra);
			const t = clamp(p.clone().sub(q.ra).dot(ab) / (ab.lengthSq() || 1));
			const d = p.distanceTo(q.ra.clone().addScaledVector(ab, t));
			return [q, Math.min(q.r + Math.max(0.012, c.tail ? th : 0.018), d * 0.985 + (c.tail ? 0 : q.fat || 0))];
		});
	}
} // thick clothes may lift hair off its modelled place, the bare body never does

// arms that keep outside the clothes

let Vc = null;
let Qc = null;
export function clearArms(L) {
	const av = L.h.av;
	const J = n => av.J[H(n)];
	const at = n => L.at.get(H(n));
	const hi = at('C_Hips');
	const ci = at('C_UpperChest');
	if (hi === undefined || ci === undefined || !av.list?.some(p => p.kind === 'skin')) return;
	if (!Vc) {
		Vc = L.fp[0].constructor;
		Qc = L.fq[0].constructor;
	}
	const o = (av.around ||= {
		...outline(av),
		fore: Math.min(
			0.075,
			girth(av, /L_LowerArm$/, J('L_LowerArm'), J('L_Hand'), { arms: true, share: 0.75 }),
		),
		up: Math.min(
			0.085,
			girth(av, /L_UpperArm$/, J('L_UpperArm'), J('L_LowerArm'), { arms: true, share: 0.75 }),
		),
	});
	const A = L.fp[hi];
	const ab = new Vc().copy(L.fp[ci]).sub(A);
	const len = ab.length() || 1;
	const a0 = J('C_Hips');
	const a1 = J('C_UpperChest');
	const q = new Qc();
	const qi = new Qc();
	const need = (p, th) => {
		const d = new Vc().copy(p).sub(A);
		const t = d.dot(ab) / (len * len);
		if (t > 1.02 || t < -0.75) return new Vc();
		const u = Math.max(0, Math.min(1, t));
		q.copy(L.fq[hi]).slerp(L.fq[ci], u);
		d.addScaledVector(ab, -t).applyQuaternion(qi.copy(q).invert());
		const y = a0[1] + (a1[1] - a0[1]) * t;
		const Z = a0[2] + (a1[2] - a0[2]) * u + d.z - o.z0;
		const r = Math.hypot(d.x, Z);
		const R = o.at(y, Math.atan2(d.x, Z)) + th;
		if (r >= R || r < 1e-4) return new Vc();
		const e =
			Math.min(R - r, 0.1) * clamp((r - 0.015) / 0.05) * clamp((t + 0.75) / 0.3) * clamp((1.02 - t) / 0.12);
		return new Vc((d.x / r) * e, 0, (Z / r) * e).applyQuaternion(q);
	};
	for (const s of ['L', 'R']) {
		const M = L.hands[s];
		const pk = M.k === 'pocket' ? clamp(M.w * 2) : 0;
		const set = /nape|chin|eye/.test(M.k) ? clamp(M.w * 2) : 0;
		const i = at(s + '_Hand');
		const u = at(s + '_UpperArm');
		const l = at(s + '_LowerArm');
		if (i === undefined) continue;
		L.refresh(s);
		const m = s === 'L' ? 1 : -1;
		const w = L.fp[i];
		const e = L.fp[l];
		const palm = new Vc(m * 0.07 * L.k, 0, 0).applyQuaternion(L.fq[i]).add(w);
		const hand = need(palm, 0.02);
		const wr = need(w, pk ? lerp(o.fore * 0.8, 0.004, pk) : o.fore * 0.8);
		const fo = need(new Vc().copy(w).lerp(e, 0.5), o.fore);
		const el = need(e, o.up * 0.9);
		if (pk || wr.lengthSq() > hand.lengthSq()) hand.copy(wr);
		const g = (pk || hand.lengthSq() > fo.lengthSq() ? hand : fo).clone().multiplyScalar(1 - set);
		if (g.lengthSq() + el.lengthSq() < 1e-8) continue;
		const keep = L.fq[i].clone();
		const goal = new Vc().copy(w).add(g);
		const pole = new Vc()
			.copy(e)
			.add(el)
			.addScaledVector(fo, 0.7 + set + pk)
			.sub(L.fp[u]);
		L.limb(u, l, i, goal, pole, L.len[s][2], L.len[s][3]);
		L.setWorld(i, keep);
	}
}

// worn pieces and tails as solids for the solver
const pct = (l, p) => {
	const s = Float32Array.from(l).sort();
	return s[Math.min(s.length - 1, Math.floor(s.length * p))];
};
const strong = (p, v) => {
	let b = 0;
	let w = -1;
	for (let e = v * 4; e < v * 4 + 4; e++)
		if (p.sw[e] > w) {
			w = p.sw[e];
			b = p.si[e];
		}
	return b;
};

function bars(lo, hi) {
	const s = [0, 1, 2].map(c => hi[c] - lo[c]);
	const m = [0, 1, 2].map(c => (hi[c] + lo[c]) / 2);
	const ax = [0, 1, 2].sort((a, b) => s[a] - s[b]);
	const r = Math.max(0.012, s[ax[0]] / 2);
	const long = ax[2];
	const wide = ax[1];
	const n = Math.max(1, Math.min(3, Math.ceil((s[wide] / 2 - r) / r) + 1));
	const out = [];
	for (let i = 0; i < n; i++) {
		const a = m.slice();
		const e = m.slice();
		const off = n > 1 ? lerp(-1, 1, i / (n - 1)) * Math.max(0, s[wide] / 2 - r) : 0;
		const h = Math.max(0, s[long] / 2 - r);
		a[wide] += off;
		e[wide] += off;
		a[long] -= h;
		e[long] += h;
		out.push([a, e, r]);
	}
	return out;
}

export function solids(av) {
	if (av.solidL) return av.solidL;
	if (!av.list?.some(p => p.kind === 'skin') || !av.J[H('C_UpperChest')] || !av.skel) return (av.solidL = []);
	const J = n => av.J[H(n)];
	const out = [];
	const names = av.skel.bones.map(b => b.name);
	const uc = J('C_UpperChest');
	const nk = J('C_Neck');
	const hd = J('C_Head');
	const sh = J('L_UpperArm');
	const k = hd[1] / 1.32;
	const put = (bone, a, b, ra, rb, group, of) => {
		const j = av.J[bone];
		if (j) out.push({ bone, a: a.map((v, i) => v - j[i]), b: b.map((v, i) => v - j[i]), ra, rb, group, of });
	};
	const each = (keys, f, head, near) => {
		for (const p of av.list) {
			if (p.kind !== 'cloth' || (p.space === 'head') !== !!head || !p.idx.length || !keys.test(p.key))
				continue;
			const live = new Uint8Array(p.n);
			for (const v of p.idx) live[v] = 1;
			for (let v = 0; v < p.n; v++)
				if (live[v] && (!near || near(p.pos[v * 3], p.pos[v * 3 + 1])))
					f(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2], names[strong(p, v)], p);
		}
	};
	// bags and pouches: what stands more than 15 mm off the clothes, in clumps
	const line = outline(av);
	const cells = new Map();
	const C = 0.035 * k;
	const kinds = [];
	const cell = (x, y, z, n) => ((n * 1024 + x) * 1024 + y) * 1024 + z;
	each({ test: q => !SNUG.test(q) && !/^(tail|wings|ears|horns)$/.test(q) }, (x, y, z, b, p) => {
		if (!/_C_/.test(b) || /_(Neck|Head)$/.test(b) || y < line.y0) return;
		const Z = z - line.z0;
		const off = Math.hypot(x, Z) - line.at(Math.min(y, line.y1), Math.atan2(x, Z));
		if (off < 0.015 && y < sh[1] + 0.01) return;
		const X = Math.floor(x / C) + 512;
		const Y = Math.floor(y / C) + 512;
		const W = Math.floor(z / C) + 512;
		let n = kinds.indexOf(p.key);
		if (n < 0) n = kinds.push(p.key) - 1;
		const key = cell(X, Y, W, n);
		let c = cells.get(key);
		if (!c) cells.set(key, (c = { p: [], at: [X, Y, W], n, k: p.key, b: {} }));
		c.p.push([x, y, z]);
		c.b[b] = (c.b[b] || 0) + 1;
	});
	for (const c of cells.values()) {
		if (c.done) continue;
		const pts = [];
		const bones = {};
		const q = [c];
		c.done = 1;
		while (q.length) {
			const g = q.pop();
			pts.push(...g.p);
			for (const b in g.b) bones[b] = (bones[b] || 0) + g.b[b];
			for (let x = -1; x <= 1; x++)
				for (let y = -1; y <= 1; y++)
					for (let z = -1; z <= 1; z++) {
						const w = cells.get(cell(g.at[0] + x, g.at[1] + y, g.at[2] + z, c.n));
						if (w && !w.done) {
							w.done = 1;
							q.push(w);
						}
					}
		}
		if (pts.length < 40) continue;
		const lo = [0, 1, 2].map(i =>
			pct(
				pts.map(v => v[i]),
				0.03,
			),
		);
		const hi = [0, 1, 2].map(i =>
			pct(
				pts.map(v => v[i]),
				0.97,
			),
		);
		if (Math.max(hi[0] - lo[0], hi[1] - lo[1]) < 0.045 * k) continue;
		const bone = Object.entries(bones).sort((a, b) => b[1] - a[1])[0][0];
		for (const [a, b, r] of bars(lo, hi)) put(bone, a, b, r, r, 'pack', c.k);
	}

	const N = 10;
	const ring = Array.from({ length: N }, () => ({ r: [], y: [], of: {} }));
	const bare = outline(av, { keys: /^body$/, top: hd[1] - 0.015 * k });
	each(
		/^(top|outer|cape|neck|coat)$/,
		(x, y, z, b, p) => {
			if (!/_(Neck|UpperChest|Head)$/.test(b) || y < uc[1] || y > hd[1] + 0.04 * k) return;
			const Z = z - nk[2];
			const a = Math.atan2(x, Z);
			const off = Math.hypot(x, z - bare.z0) - bare.at(Math.min(y, bare.y1), Math.atan2(x, z - bare.z0));
			if (off < 0.026 * k || (Math.abs(x) > sh[0] * 0.95 && y < nk[1])) return;
			const g = ring[Math.floor(((a / TAU + 1) % 1) * N) % N];
			g.r.push(Math.hypot(x, Z));
			g.y.push(y);
			g.of[p.key] = (g.of[p.key] || 0) + 1;
		},
		0,
		(x, y) => y >= uc[1] && y <= hd[1] + 0.04 * k,
	);
	ring.forEach((g, i) => {
		if (g.r.length < 12) return;
		const r0 = pct(g.r, 0.1);
		const r1 = pct(g.r, 0.92);
		const y0 = pct(g.y, 0.08);
		const y1 = pct(g.y, 0.94);
		const rad = clamp(Math.min((r1 - r0) / 2, (y1 - y0) / 2), 0.012 * k, 0.05 * k);
		const Q = r1 - rad;
		const a0 = (i / N) * TAU;
		const a1 = ((i + 1) / N) * TAU;
		const at = (a, y) => [Math.sin(a) * Q, y, nk[2] + Math.cos(a) * Q];
		const hs = y1 - y0 > rad * 3.2 ? [y0 + rad, y1 - rad] : [(y0 + y1) / 2];
		for (const y of hs)
			put(
				H('C_UpperChest'),
				at(a0, y),
				at(a1, y),
				rad,
				rad,
				'worn',
				Object.entries(g.of).sort((a, b) => b[1] - a[1])[0][0],
			);
	});
	// shoulders: plates and padding round the first third of the upper arm
	for (const s of ['L', 'R']) {
		const A = J(s + '_UpperArm');
		const E = J(s + '_LowerArm');
		const a = mid(A, J(s + '_Shoulder'), 0.25);
		const b = mid(A, E, 0.3);
		const rx = new RegExp(s + '_(UpperArm|Shoulder)$');
		const body = girth(av, rx, a, b, { share: 0.9, arms: true, keys: /^body$/ });
		const l = [];
		const of = {};
		each(
			/^(top|outer|shoulders|armour|cape|coat|sleeves)$/,
			(x, y, z, n, p) => {
				if (!rx.test(n)) return;
				const t =
					((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) /
					((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2);
				if (t < -0.1 || t > 1.1) return;
				l.push(away([x, y, z], a, b));
				of[p.key] = (of[p.key] || 0) + 1;
			},
			0,
			x => (s === 'L' ? x : -x) > 0.02,
		);
		if (l.length < 12) continue;
		const r = Math.min(pct(l, 0.92), 0.13 * k);
		if (r > body + 0.006)
			put(H(s + '_UpperArm'), a, b, r, r, 'worn', Object.entries(of).sort((x, y) => y[1] - x[1])[0][0]);
	}
	// hats: the edge that hair hangs over, at the back and sides
	{
		const M = 12;
		const edge = Array.from({ length: M }, () => []);
		each(
			/^hat$/,
			(x, y, z) => {
				edge[Math.floor(((Math.atan2(x, z - hd[2]) / TAU + 1) % 1) * M) % M].push([
					Math.hypot(x, z - hd[2]),
					y,
				]);
			},
			1,
		);
		const low = edge.map(l => {
			if (l.length < 6) return null;
			const y = pct(
				l.map(q => q[1]),
				0.04,
			);
			const n = l.filter(q => q[1] < y + 0.02 * k);
			return [
				pct(
					n.map(q => q[0]),
					0.8,
				),
				y + 0.008 * k,
			];
		});
		for (let i = 3; i < 9; i++) {
			const p = low[i];
			const q = low[i + 1] || p;
			if (!p || p[1] > hd[1] + 0.16 * k) continue;
			const r = 0.01 * k;
			const at = (a, e) => [Math.sin(a) * (e[0] - r * 0.5), e[1], hd[2] + Math.cos(a) * (e[0] - r * 0.5)];
			put(H('C_Head'), at(((i + 0.5) / M) * TAU, p), at(((i + 1.5) / M) * TAU, q), r, r, 'hat', 'hat');
		}
	}
	// wings: along the arm of each one
	for (const id in av.J) {
		const m = /^(wings:\w+?[LR])0$/.exec(id);
		if (!m || !av.bones[id]) continue;
		const p = [0, 1, 2].map(i => av.J[m[1] + i]).filter(Boolean);
		const r = 0.024 * k;
		if (p[1]) put(id, p[0], p[1], r * 1.2, r, 'wing', 'wings');
		if (p[2] && av.bones[m[1] + 1]) put(m[1] + 1, p[1], mid(p[1], p[2], 0.5), r, r * 0.8, 'wing', 'wings');
	}

	const T = tailSizes(av);
	for (const id in T) {
		const e = av.tailNext[id];
		if (e && av.bones[id]) put(id, av.J[id], av.J[e], T[id], T[e] ?? T[id] * 0.7, 'tail', 'tail');
	}
	return (av.solidL = out);
}

export function tailSizes(av) {
	if (av.tailR) return av.tailR;
	const R = (av.tailR = {});
	const kids = {};
	const next = (av.tailNext = {});
	const names = av.skel.bones.map(b => b.name);
	for (const id in av.par) (kids[av.par[id]] ||= []).push(id);
	const S = (av.springs || []).filter(s => s.key === 'tail' || /tail/i.test(s.what || ''));
	const chain = id => {
		const l = [];
		while (id && av.J[id] && l.length < 40) {
			l.push(id);
			id = (kids[id] || [])[0];
		}
		return l;
	};
	const D = {};
	const all = S.flatMap(s => s.bones.map(chain));
	for (const l of all)
		l.forEach((id, i) => {
			if (l[i + 1]) {
				next[id] = l[i + 1];
				D[id] = { a: av.J[id], e: av.J[l[i + 1]], r: [] };
			}
		});
	for (const p of av.list) {
		if (p.key !== 'tail' || !p.idx.length) continue;
		const live = new Uint8Array(p.n);
		for (const v of p.idx) live[v] = 1;
		for (let v = 0; v < p.n; v++) {
			if (!live[v]) continue;
			const d = D[names[strong(p, v)]];
			if (d) d.r.push(away([p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]], d.a, d.e));
		}
	}
	for (const id in D) R[id] = D[id].r.length > 8 ? pct(D[id].r, 0.85) : 0;
	for (const l of all) for (let i = 1; i < l.length; i++) if (R[l[i]] === 0) R[l[i]] = R[l[i - 1]] * 0.7;
	for (const s of S) {
		const l = chain(s.bones[0]).filter(id => R[id] !== undefined);
		if (l.length) s.thick = l.map(id => R[id] || 0.02);
	}
	return R;
}

// what lies on top presses what lies below

const PRESS = /^(belt|harness|armour|chestplate|work|tech|folk|waistlay|apron|waistplate)$/;
const UNDERNEATH = /^(legs|top|outer|belt|harness|armour|chestplate|work|folk|legstrap)$/;
const AIR = 0.0035;
const LAYER = 0.004;
export function press(list, J) {
	const hips = J[H('C_Hips')];
	const uc = J[H('C_UpperChest')];
	const sh = J[H('L_UpperArm')];
	const hd = J[H('C_Head')];
	if (!uc || !sh) return 0;
	const ups = list
		.filter(
			p => p.kind === 'cloth' && p.space !== 'head' && p.idx.length && PRESS.test(p.key) && orderOf(p.key),
		)
		.sort((a, b) => place(a.key) - place(b.key));
	const coat = list.filter(
		p => p.key === 'outer' && p.kind === 'cloth' && p.space !== 'head' && p.idx.length,
	);
	const bibs = ups.filter(p => p.key === 'apron'); /* an apron is worn on the dress and under the coat */
	const skirts = coat.length ? list.filter(p => p.key === 'legs' && p.skirt && p.idx.length) : [];
	const inside = [...bibs, ...skirts];
	if (!ups.length && !(coat.length && inside.length)) return 0;
	const k = hd[1] / 1.32;
	const C = 0.012 * k;
	const NA = 96;
	const TAU = Math.PI * 2;
	const y0 = J[H(skirts.length ? 'L_Foot' : 'L_LowerLeg')][1];
	const NY = Math.ceil((sh[1] + 0.06 * k - y0) / C) + 2;
	const zc = y => {
		const t = clamp((y - hips[1]) / (uc[1] - hips[1]));
		return hips[2] + (uc[2] - hips[2]) * t;
	};
	const armOf = new Map();
	// points of the sleeves are not part of the trunk
	const arms = p => {
		let a = armOf.get(p);
		if (!a) {
			const A = p.ids.map(n => ARM.test(n));
			a = new Uint8Array(p.n);
			for (let v = 0; v < p.n; v++) {
				let w = 0;
				for (let e = v * 4; e < v * 4 + 4; e++) if (A[p.si[e]]) w += p.sw[e];
				a[v] = w > 0.45 ? 1 : 0;
			}
			armOf.set(p, a);
		}
		return a;
	};
	const cyl = (p, v) => {
		const y = p.pos[v * 3 + 1];
		const x = p.pos[v * 3];
		const z = p.pos[v * 3 + 2] - zc(y);
		return [(y - y0) / C, ((Math.atan2(x, z) / TAU + 1) % 1) * NA, Math.hypot(x, z)];
	};

	const table = (ps, inner) => {
		const T = new Float32Array(NY * NA).fill(inner ? 9 : 0);
		for (const p of ps) {
			const a = arms(p);
			const I = p.idx;
			for (let i = 0; i < I.length; i += 3) {
				if (a[I[i]] || a[I[i + 1]] || a[I[i + 2]]) continue;
				const q = [cyl(p, I[i]), cyl(p, I[i + 1]), cyl(p, I[i + 2])];
				if (Math.max(q[0][0], q[1][0], q[2][0]) < 0 || Math.min(q[0][0], q[1][0], q[2][0]) > NY - 1) continue;
				for (const e of [1, 2]) {
					if (q[e][1] - q[0][1] > NA / 2) q[e][1] -= NA;
					else if (q[0][1] - q[e][1] > NA / 2) q[e][1] += NA;
				}
				const n = clamp(
					Math.ceil(
						Math.max(
							Math.abs(q[0][0] - q[1][0]),
							Math.abs(q[0][0] - q[2][0]),
							Math.abs(q[1][0] - q[2][0]),
							Math.abs(q[0][1] - q[1][1]),
							Math.abs(q[0][1] - q[2][1]),
							Math.abs(q[1][1] - q[2][1]),
						) * 1.3,
					),
					1,
					14,
				);
				for (let u = 0; u <= n; u++)
					for (let w = 0; w <= n - u; w++) {
						const f = u / n;
						const g = w / n;
						const h = 1 - f - g;
						const j = Math.round(q[0][0] * h + q[1][0] * f + q[2][0] * g);
						if (j < 0 || j >= NY) continue;
						const b = ((Math.round(q[0][1] * h + q[1][1] * f + q[2][1] * g) % NA) + NA) % NA;
						const r = q[0][2] * h + q[1][2] * f + q[2][2] * g;
						const c = j * NA + b;
						if (inner ? r < T[c] : r > T[c]) T[c] = r;
					}
			}
		}
		return T;
	};
	const skin = table(
		list.filter(p => p.key === 'body' && p.kind === 'skin' && p.space !== 'head'),
		false,
	);
	let moved = 0;
	for (const U of [...(inside.length ? coat : []), ...ups]) {
		const flat = U.key === 'outer';
		const rank = place(U.key);
		const low = flat
			? inside
			: list.filter(
					p =>
						p !== U &&
						p.key !== U.key &&
						p.kind === 'cloth' &&
						p.space !== 'head' &&
						p.idx.length &&
						UNDERNEATH.test(p.key) &&
						!(U.key === 'apron' && p.key === 'outer') &&
						(place(p.key) < rank || (p.key === 'legstrap' && U.key === 'waistlay')),
				);
		if (!low.length) continue;
		const deep = new Set(low.map(p => p.key)).size;
		const lim = table([U], true);
		const out = table(low, false);
		const away = new Float32Array(NY * NA);
		const roomOf = new Float32Array(NY * NA).fill(9);
		let any = 0;
		for (let c = 0; c < NY * NA; c++) {
			if (lim[c] > 8 || !out[c]) continue;
			const over = out[c] + AIR * k - lim[c];
			if (over <= 0) continue;
			const can = Math.min(
				(flat ? 0.065 : MOST * 0.75) * k,
				Math.max(0, out[c] - Math.max(skin[c] + (0.002 + (LAYER + 0.0015) * deep) * k, lim[c] - 0.05 * k)),
			);
			const rest2 = Math.max(0, over - can);
			away[c] = Math.min(rest2, 0.02 * k);
			roomOf[c] = lim[c] + away[c] - AIR * k;
			any++;
		}
		if (!any) continue;
		// the upper piece moves out as one smooth field, so a plate keeps its shape
		if (away.some(v => v > 0)) {
			if (orderOf(U.key).kind === 'solid')
				for (let q = 0; q < 6; q++) {
					/* a stiff thing gives way as a whole, not in dents */ const D = away.slice();
					for (let j = 0; j < NY; j++)
						for (let b = 0; b < NA; b++) {
							const c = j * NA + b;
							away[c] = Math.max(
								D[c],
								D[j * NA + ((b + 1) % NA)],
								D[j * NA + ((b + NA - 1) % NA)],
								D[Math.max(0, j - 1) * NA + b],
								D[Math.min(NY - 1, j + 1) * NA + b],
							);
						}
				}
			for (let q = 0; q < 12; q++) {
				const D = away.slice();
				for (let j = 0; j < NY; j++)
					for (let b = 0; b < NA; b++) {
						const c = j * NA + b;
						const l = [
							D[j * NA + ((b + 1) % NA)],
							D[j * NA + ((b + NA - 1) % NA)],
							D[Math.max(0, j - 1) * NA + b],
							D[Math.min(NY - 1, j + 1) * NA + b],
						];
						away[c] = Math.max(away[c], ((D[c] * 2 + l[0] + l[1] + l[2] + l[3]) / 6) * 0.98);
					}
			}
			const a = arms(U);
			for (const v of used(U)) {
				if (a[v]) continue;
				const [j, b, r] = cyl(U, v);
				const J2 = Math.round(j);
				if (J2 < 0 || J2 >= NY || r < 1e-4) continue;
				const d = away[J2 * NA + (Math.round(b) % NA)];
				if (!d) continue;
				const f = (r + d) / r;
				const z = zc(U.pos[v * 3 + 1]);
				U.pos[v * 3] *= f;
				U.pos[v * 3 + 2] = z + (U.pos[v * 3 + 2] - z) * f;
				moved++;
			}
			for (let c = 0; c < NY * NA; c++) if (roomOf[c] < 8) roomOf[c] = lim[c] + away[c] - AIR * k;
		}

		const kinds = [...new Set(low.map(p => p.key))].sort((a, b) => place(b) - place(a));
		for (const key of kinds) {
			const set = low.filter(p => p.key === key);
			const was = roomOf.slice();
			const near = was.map((m, c) =>
				Math.min(m, was[c - 1] ?? 9, was[c + 1] ?? 9, was[c - NA] ?? 9, was[c + NA] ?? 9),
			);
			for (const p of set) {
				const a = arms(p);
				for (const v of used(p)) {
					if (a[v] || p.hold?.[v]) continue;
					const [j, b, r] = cyl(p, v);
					const J2 = Math.round(j);
					if (J2 < 0 || J2 >= NY || r < 1e-4) continue;
					const c = J2 * NA + (Math.round(b) % NA);
					let m = near[c];
					{
						const j0 = Math.min(NY - 2, Math.floor(j));
						const b0 = Math.floor(b);
						const u = j - j0;
						const w = b - b0;
						const q = [
							near[j0 * NA + (b0 % NA)],
							near[j0 * NA + ((b0 + 1) % NA)],
							near[(j0 + 1) * NA + (b0 % NA)],
							near[(j0 + 1) * NA + ((b0 + 1) % NA)],
						];
						if (j0 >= 0 && Math.max(...q) < 8) m = lerp(lerp(q[0], q[1], w), lerp(q[2], q[3], w), u);
					}
					if (m > 8 || r <= m - LAYER * k) continue;
					const over = r - m;
					const hard = 1 - Math.exp(-(over + LAYER * k) / (0.012 * k));
					const t =
						m - LAYER * k + LAYER * k * hard - (Math.round(p.uv[v * 2]) === 2 ? 0.0035 * k * hard : 0);
					const f = Math.max(t, Math.min(r, skin[c] + 0.003 * k), r - (flat ? 0.075 : MOST) * k) / r;
					const z = zc(p.pos[v * 3 + 1]);
					p.pos[v * 3] *= f;
					p.pos[v * 3 + 2] = z + (p.pos[v * 3 + 2] - z) * f;
					moved++;
				}
			}
			if (key !== kinds[kinds.length - 1]) {
				const T = table(set, true);
				for (let c = 0; c < NY * NA; c++)
					if (roomOf[c] < 8 && T[c] < 8) roomOf[c] = Math.min(roomOf[c], T[c] - 0.0015 * k);
			}
		}
	}
	return moved;
}

// the ends of a scarf on the front of a cape

const HANGS = 0.22;
export function onCape(list, J) {
	const nk = J[H('C_Neck')];
	const hips = J[H('C_Hips')];
	const hd = J[H('C_Head')];
	if (!nk || !hips) return 0;
	const ends = list.filter(
		p =>
			p.key === 'neck' &&
			p.kind === 'cloth' &&
			!p.rides /* that one hangs on the cloth of the cape itself */ &&
			p.addBones?.length &&
			p.idx.length,
	);
	const capes = list.filter(
		p => p.key === 'cape' && p.kind === 'cloth' && !p.trim && p.space !== 'head' && p.idx.length,
	);
	if (!capes.length) return 0;
	{
		const k = hd[1] / 1.32;
		const hood = list.some(p => p.key === 'cape' && (p.hold || p.space === 'head'));
		if (!hood)
			for (const p of list)
				if (
					p.key === 'neck' &&
					p.kind === 'cloth' &&
					!p.inCape &&
					!p.rides &&
					p.idx.length &&
					!p.addBones?.length &&
					(p.layer ?? 0) < 7.2 &&
					used(p).some(v => Math.abs(p.pos[v * 3]) > 0.075 * k && p.pos[v * 3 + 1] > nk[1] - 0.05 * k)
				)
					p.layer = 7.2;
	}
	if (!ends.length) return 0;
	const k = hd[1] / 1.32;
	const S = 0.012 * k;
	const NX = 56;
	const x0 = (-NX * S) / 2;
	const y0 = hips[1] - 0.35 * k;
	const NY = Math.ceil((nk[1] + 0.05 * k - y0) / S);
	const Z = new Float32Array(NX * NY).fill(-9);
	const In = new Float32Array(NX * NY).fill(9);
	const cell = (x, y) => {
		const i = Math.round((x - x0) / S);
		const j = Math.round((y - y0) / S);
		return i < 0 || j < 0 || i >= NX || j >= NY ? -1 : j * NX + i;
	};
	for (const p of capes) {
		const X = p.pos;
		const I = p.idx;
		for (let t = 0; t < I.length; t += 3) {
			const a = I[t] * 3;
			const b = I[t + 1] * 3;
			const c = I[t + 2] * 3;
			if (Math.max(X[a + 2], X[b + 2], X[c + 2]) < nk[2]) continue;
			const n = clamp(
				Math.ceil(
					(Math.max(
						Math.abs(X[a] - X[b]),
						Math.abs(X[a] - X[c]),
						Math.abs(X[b] - X[c]),
						Math.abs(X[a + 1] - X[b + 1]),
						Math.abs(X[a + 1] - X[c + 1]),
						Math.abs(X[b + 1] - X[c + 1]),
					) /
						S) *
						1.4,
				),
				1,
				16,
			);
			for (let u = 0; u <= n; u++)
				for (let w = 0; w <= n - u; w++) {
					const f = u / n;
					const g = w / n;
					const h = 1 - f - g;
					const q = cell(X[a] * h + X[b] * f + X[c] * g, X[a + 1] * h + X[b + 1] * f + X[c + 1] * g);
					const z = X[a + 2] * h + X[b + 2] * f + X[c + 2] * g + 0.007 * k;
					if (q >= 0 && z > Z[q] && z > nk[2]) Z[q] = z;
				}
		}
	}
	for (let r = 0; r < 3; r++) {
		for (let j = NY - 2; j >= 0; j--)
			for (let i = 0; i < NX; i++) Z[j * NX + i] = Math.max(Z[j * NX + i], Z[(j + 1) * NX + i] - HANGS * S);
		for (let j = 1; j < NY; j++)
			for (let i = 0; i < NX; i++) Z[j * NX + i] = Math.max(Z[j * NX + i], Z[(j - 1) * NX + i] - 1.1 * S);
		for (let j = 0; j < NY; j++) {
			for (let i = 1; i < NX; i++) Z[j * NX + i] = Math.max(Z[j * NX + i], Z[j * NX + i - 1] - 1.4 * S);
			for (let i = NX - 2; i >= 0; i--) Z[j * NX + i] = Math.max(Z[j * NX + i], Z[j * NX + i + 1] - 1.4 * S);
		}
	}
	for (const p of ends)
		for (const v of used(p)) {
			const q = cell(p.pos[v * 3], p.pos[v * 3 + 1]);
			if (q >= 0)
				for (const e of [q, q - 1, q + 1, q - NX, q + NX])
					if (p.pos[v * 3 + 2] < In[e]) In[e] = p.pos[v * 3 + 2];
		}
	const D = new Float32Array(NX * NY);
	for (let q = 0; q < D.length; q++) if (In[q] < 8) D[q] = Math.max(0, Z[q] - In[q]);
	for (let r = 0; r < 6; r++) {
		const C = D.slice();
		for (let j = 1; j < NY - 1; j++)
			for (let i = 1; i < NX - 1; i++) {
				const q = j * NX + i;
				let m = C[q] * 2;
				let n = 2;
				for (const e of [q - 1, q + 1, q - NX, q + NX])
					if (In[e] < 8) {
						m += C[e];
						n++;
					}
				D[q] = In[q] < 8 ? Math.max(C[q], m / n) : m / n;
			}
	}
	const at = (x, y) => {
		const fx = clamp((x - x0) / S, 0, NX - 1.001);
		const fy = clamp((y - y0) / S, 0, NY - 1.001);
		const i = Math.floor(fx);
		const j = Math.floor(fy);
		const a = fx - i;
		const b = fy - j;
		const q = j * NX + i;
		return lerp(lerp(D[q], D[q + 1], a), lerp(D[q + NX], D[q + NX + 1], a), b);
	};
	let moved = 0;
	const ids = new Set();
	for (const p of ends) {
		p.layer = 7.3;
		for (const v of p.addBones) ids.add(v.id);
		for (let v = 0; v < p.n; v++) {
			const d = at(p.pos[v * 3], p.pos[v * 3 + 1]);
			if (d) {
				p.pos[v * 3 + 2] += d;
				moved++;
			}
		}
	}
	for (const id in J)
		if (ids.has(id) || (/_end$/.test(id) && ids.has(id.slice(0, -4)))) {
			const j = J[id];
			const d = at(j[0], j[1]);
			if (d) J[id] = [j[0], j[1], j[2] + d];
		}
	return moved;
}

// long hair over a bag

const USED = new WeakMap();
const used = p => {
	let u = USED.get(p.idx);
	if (!u) {
		const f = new Uint8Array(p.n);
		const l = [];
		for (const v of p.idx)
			if (!f[v]) {
				f[v] = 1;
				l.push(v);
			}
		USED.set(p.idx, (u = l));
	}
	return u;
};
const BAGS = new WeakMap();
export function bagsOf(list, J) {
	if (BAGS.has(list)) return BAGS.get(list);
	const r = findBags(list, J);
	BAGS.set(list, r);
	return r;
}
function findBags(list, J) {
	const uc = J[H('C_UpperChest')];
	const hips = J[H('C_Hips')];
	const hd = J[H('C_Head')];
	if (!uc) return [];
	const k = hd[1] / 1.32;
	const out = [];
	for (const key of new Set(
		list
			.filter(
				p =>
					p.kind === 'cloth' &&
					p.space !== 'head' &&
					!SNUG.test(p.key) &&
					!/^(tail|wings|ears|horns|belt)$/.test(p.key),
			)
			.map(p => p.key),
	)) {
		const P = [[], [], []];
		for (const p of list)
			if (p.key === key && p.idx.length)
				for (const v of used(p)) {
					if (p.strap?.[v]) continue;
					const z = p.pos[v * 3 + 2];
					if (z < uc[2] - 0.055 * k && p.pos[v * 3 + 1] > hips[1] - 0.05 * k)
						for (let c = 0; c < 3; c++) P[c].push(p.pos[v * 3 + c]);
				}
		if (P[0].length < 60) continue;
		const lo = P.map(l => pct(l, 0.03));
		const hi = P.map(l => pct(l, 0.97));
		lo[2] = pct(P[2], 0.01);
		if (hi[0] - lo[0] < 0.13 * k || hi[2] - lo[2] < 0.05 * k || Math.abs(hi[0] + lo[0]) > 0.06 * k) continue;
		const Z = [];
		for (const p of list)
			if (p.key === 'cape' && p.space !== 'head' && p.idx.length)
				for (const v of used(p)) {
					const x = p.pos[v * 3];
					const y = p.pos[v * 3 + 1];
					const z = p.pos[v * 3 + 2];
					if (z < lo[2] + 0.02 * k && y > lo[1] && y < hi[1] && x > lo[0] && x < hi[0]) Z.push(z);
				}
		if (Z.length > 12) {
			lo[2] = Math.min(lo[2], pct(Z, 0.1));
			hi[1] += 0.01 * k;
		}
		out.push({ lo, hi });
	}
	return out;
} // a cape over the bag belongs to it: hair lies on the cape

const ONBACK = /^(back|backpiece|harness)$/;
const UPHILL = 0.62;
const FALL = 0.16;
const ASIDE = 1.7;
const THICK = 0.05;
export function drape(list, J) {
	press(list, J);
	onCape(list, J);
	const hd = J[H('C_Head')];
	const nk = J[H('C_Neck')];
	const hips = J[H('C_Hips')];
	const uc = J[H('C_UpperChest')];
	if (!hd || !nk || !uc) return false;
	const k = hd[1] / 1.32;
	const hair = list.filter(p => p.kind === 'hair' && p.idx.length);
	if (!hair.length) return false;
	const S = 0.014 * k;
	const NX = 46;
	const x0 = (-NX * S) / 2;
	const y0 = hips[1] - 0.35 * k;
	const NY = Math.ceil((hd[1] + 0.1 * k - y0) / S);
	const Z = new Float32Array(NX * NY).fill(9);
	const ease = (a, b, v) => {
		const t = clamp((v - a) / (b - a));
		return t * t * (3 - 2 * t);
	};
	let any = 0;
	for (const p of list) {
		if (p.kind !== 'cloth' || p.space === 'head' || !p.idx.length) continue;
		const wing = p.key === 'wings';
		const back = wing || ONBACK.test(p.key);
		const roll = p.key === 'neck' && !p.hold;
		if (!back && !roll && !p.hold) continue;
		const X = p.pos;
		const I = p.idx;
		const lim = back ? uc[2] - 0.045 * k : nk[2] - 0.03 * k;
		const low = roll ? nk[1] - 0.09 * k : -9;
		const gap = back ? 0.008 * k : 0.012 * k;
		for (let t = 0; t < I.length; t += 3) {
			const v = [I[t], I[t + 1], I[t + 2]];
			if ((p.strap && p.strap[v[0]]) || (p.hold && !p.hold[v[0]])) continue;
			const q = v.map(e => [(X[e * 3] - x0) / S, (X[e * 3 + 1] - y0) / S, X[e * 3 + 2]]);
			if (
				Math.min(q[0][2], q[1][2], q[2][2]) > lim ||
				q[0][1] * S + y0 < low ||
				(wing && (Math.abs(X[v[0] * 3]) > 0.09 * k || X[v[0] * 3 + 2] < uc[2] - 0.15 * k))
			)
				continue;
			const n = clamp(
				Math.ceil(
					Math.max(
						Math.abs(q[0][0] - q[1][0]),
						Math.abs(q[0][0] - q[2][0]),
						Math.abs(q[1][0] - q[2][0]),
						Math.abs(q[0][1] - q[1][1]),
						Math.abs(q[0][1] - q[2][1]),
						Math.abs(q[1][1] - q[2][1]),
					) * 1.3,
				),
				1,
				14,
			);
			for (let u = 0; u <= n; u++)
				for (let w = 0; w <= n - u; w++) {
					const f = u / n;
					const g = w / n;
					const h = 1 - f - g;
					const i = Math.round(q[0][0] * h + q[1][0] * f + q[2][0] * g);
					const j = Math.round(q[0][1] * h + q[1][1] * f + q[2][1] * g);
					const z = q[0][2] * h + q[1][2] * f + q[2][2] * g;
					if (i < 0 || j < 0 || i >= NX || j >= NY || z > lim) continue;
					if (z - gap < Z[j * NX + i]) {
						Z[j * NX + i] = z - gap;
						any = 1;
					}
				}
		}
	}
	if (!any) return false;
	// the cloth over it, and how high the things reach in every column
	const T = new Float32Array(NX).fill(-9);
	for (let i = 0; i < NX; i++)
		for (let j = NY - 1; j >= 0; j--)
			if (Z[j * NX + i] < 8) {
				T[i] = y0 + j * S;
				break;
			}
	for (let r = 0; r < 3; r++) {
		for (let j = 1; j < NY; j++)
			for (let i = 0; i < NX; i++) {
				const c = j * NX + i;
				Z[c] = Math.min(Z[c], Z[c - NX] + UPHILL * S);
			}
		for (let j = NY - 2; j >= 0; j--)
			for (let i = 0; i < NX; i++) {
				const c = j * NX + i;
				Z[c] = Math.min(Z[c], Z[c + NX] + FALL * S);
			}
		for (let j = 0; j < NY; j++) {
			for (let i = 1; i < NX; i++) Z[j * NX + i] = Math.min(Z[j * NX + i], Z[j * NX + i - 1] + ASIDE * S);
			for (let i = NX - 2; i >= 0; i--)
				Z[j * NX + i] = Math.min(Z[j * NX + i], Z[j * NX + i + 1] + ASIDE * S);
		}
	}
	for (let r = 0; r < 2; r++) {
		const C = Z.slice();
		for (let j = 1; j < NY - 1; j++)
			for (let i = 1; i < NX - 1; i++) {
				const c = j * NX + i;
				Z[c] = Math.min(C[c], (C[c] * 2 + C[c - 1] + C[c + 1] + C[c - NX] + C[c + NX]) / 6);
			}
	}
	const T2 = T.slice();
	for (let i = 0; i < NX; i++) for (let e = -4; e <= 4; e++) T[i] = Math.max(T[i], T2[i + e] ?? -9);
	// only where the hair reaches down to the thing
	const end = new Float32Array(NX).fill(9);
	const wz = z => ease(nk[2] + 0.05 * k, nk[2] + 0.005 * k, z);
	for (const p of hair)
		for (const v of used(p)) {
			const i = Math.round((p.pos[v * 3] - x0) / S);
			if (i < 0 || i >= NX || wz(p.pos[v * 3 + 2]) < 0.5) continue;
			const y = p.pos[v * 3 + 1];
			if (y < end[i]) end[i] = y;
		}
	const reach = Float32Array.from(end, (_, i) => {
		let m = 0;
		let n = 0;
		for (let e = -2; e <= 2; e++) {
			const q = clamp(i + e, 0, NX - 1);
			m += T[q] < -8 ? 0 : ease(T[q] + 0.035 * k, T[q] + 0.005 * k, end[q]);
			n++;
		}
		return m / n;
	});
	if (!reach.some(r => r > 0.05)) return false;
	let moved = false;
	// how thick the curtain of hair is at every place: from its outermost to its innermost point
	const A = new Float32Array(NX * NY).fill(9);
	const B = new Float32Array(NX * NY).fill(-9);
	for (const p of hair)
		for (const v of used(p)) {
			const z = p.pos[v * 3 + 2];
			if (wz(z) < 0.5) continue;
			const i = Math.round((p.pos[v * 3] - x0) / S);
			const j = Math.round((p.pos[v * 3 + 1] - y0) / S);
			for (let e = -1; e < 2; e++)
				for (let g = -1; g < 2; g++) {
					const a = i + e;
					const b = j + g;
					if (a < 0 || b < 0 || a >= NX || b >= NY) continue;
					const c = b * NX + a;
					if (z < A[c]) A[c] = z;
					if (z > B[c]) B[c] = z;
				}
		}
	const spread = M => {
		for (let r = 0; r < 10; r++) {
			const C = M.slice();
			let left = 0;
			for (let j = 0; j < NY; j++)
				for (let i = 0; i < NX; i++) {
					const c = j * NX + i;
					if (Math.abs(C[c]) < 8) continue;
					let m = 0;
					let n = 0;
					for (const q of [i ? c - 1 : -1, i < NX - 1 ? c + 1 : -1, c - NX, c + NX])
						if (q >= 0 && q < NX * NY && Math.abs(C[q]) < 8) {
							m += C[q];
							n++;
						}
					if (n) M[c] = m / n;
					else left++;
				}
			if (!left) break;
		}
		for (let c = 0; c < NX * NY; c++) if (Math.abs(M[c]) > 8) M[c] = nk[2];
		for (let r = 0; r < 5; r++) {
			const C = M.slice();
			for (let j = 1; j < NY - 1; j++)
				for (let i = 1; i < NX - 1; i++) {
					const c = j * NX + i;
					M[c] = (C[c] * 2 + C[c - 1] + C[c + 1] + C[c - NX] + C[c + NX]) / 6;
				}
		}
	};
	spread(A);
	spread(B);
	const move = (x, y, z) => {
		const w = wz(z);
		if (!w) return 0;
		const at = M => lerp(lerp(M[c], M[c + 1], a), lerp(M[c + NX], M[c + NX + 1], a), b);
		const fx = clamp((x - x0) / S, 0, NX - 1.001);
		const fy = clamp((y - y0) / S, 0, NY - 1.001);
		const i = Math.floor(fx);
		const j = Math.floor(fy);
		const a = fx - i;
		const b = fy - j;
		const c = j * NX + i;
		const F = at(Z);
		const zo = at(A);
		const zi = Math.max(at(B), zo + 0.004 * k);
		if (zi <= F) return 0;
		const th = Math.min(zi - zo, Math.max(THICK * k, F - zo));
		const to = Math.min(z, F - th * clamp((zi - z) / (zi - zo), 0, 1.3));
		return (to - z) * w * lerp(reach[i], reach[i + 1], a);
	};
	const ids = new Set();
	for (const p of hair) {
		for (const v of p.addBones || []) ids.add(v.id);
		for (const i of p.ids || []) if (!/^J_Bip/.test(i)) ids.add(i);
		for (let v = 0; v < p.n; v++) {
			const d =
				move(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]) *
				(p.free ? p.free[v] : 1); /* what a hat holds stays where it is */
			if (d) {
				p.pos[v * 3 + 2] += d;
				moved = true;
			}
		}
	}
	for (const id in J)
		if (ids.has(id) || (/_end$/.test(id) && ids.has(id.slice(0, -4)))) {
			const j = J[id];
			const d = move(...j) * (hair.some(p => p.free && p.reach?.[id] === 0) ? 0 : 1);
			if (d) J[id] = [j[0], j[1], j[2] + d];
		}
	return moved;
}
