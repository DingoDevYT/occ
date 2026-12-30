// Eye shapes and lash styles
const { abs, min, max, hypot, sin, cos, PI, sign } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const smooth = (a, b, v) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
// bake: lid poses mixed in for good
export const EYESHAPES = {
	soft: { n: 'Soft', bake: {}, line: [0, 0, 0, 0], iris: 1 },
	round: { n: 'Round', bake: { eye_spread: 0.16 }, line: [0, 0, 0.1, -0.12], wide: -0.04, iris: 1.12 },
	droopy: { n: 'Droopy', bake: { eye_sorrow: 0.34 }, line: [-0.42, 0.1, -0.02, -0.06], iris: 1.08 },
	sharp: { n: 'Sharp', bake: { eye_angry: 0.25 }, line: [0.34, -0.14, -0.16, 0.1], wide: 0.05, iris: 0.98 },
	cat: { n: 'Cat', bake: {}, line: [0.46, -0.26, 0.02, 0.02], wide: 0.07, iris: 1.08 },
	sleepy: { n: 'Sleepy', bake: { eye_close: 0.26 }, line: [-0.12, 0, 0, 0.04], iris: 1.08 },
	narrow: {
		n: 'Narrow',
		bake: { eye_close: 0.16, eye_fun: 0.22 },
		line: [0.12, -0.06, 0, 0.06],
		wide: 0.09,
		iris: 1.0,
	},
	almond: { n: 'Almond', bake: { eye_fun: 0.1 }, line: [0.16, -0.1, -0.04, 0.02], wide: 0.08, iris: 1.05 },
	gentle: { n: 'Gentle smile', bake: { eye_fun: 0.34 }, line: [-0.16, 0.04, 0.06, 0.08], iris: 1.1 },
	doll: { n: 'Doll', bake: { eye_spread: 0.1 }, line: [-0.1, 0, 0.16, -0.2], wide: -0.02, iris: 1.22 },
	stern: {
		n: 'Stern',
		bake: { eye_angry: 0.3, eye_close: 0.1 },
		line: [0.1, -0.12, -0.26, 0.1],
		wide: 0.04,
		iris: 0.98,
	},
	tired: {
		n: 'Tired',
		bake: { eye_sorrow: 0.3, eye_close: 0.16 },
		line: [-0.26, 0.06, 0, -0.12],
		iris: 1.04,
	},
};
export const LASHES = {
	full: 'Full',
	light: 'Light',
	bold: 'Bold line',
	winged: 'Winged',
	spiky: 'Spiky',
	doll: 'Doll, top and bottom',
	down: 'Outer corners',
	none: 'None',
};
const PART = /Face_00_SKIN|EyeWhite|Eyeline|Eyelash|Iris|Highlight|EyeExtra/;
const name = n => n.replace(/^.*Fcl_/, '').toLowerCase();
export const eyeShape = v => {
	const q = typeof v === 'string' ? { s: v } : v || {};
	const S = EYESHAPES[q.s];
	return S && q.s !== 'soft' ? { S, a: q.a ?? 1 } : null;
};
// Gear entry, runs on the untouched face. F: frame(B) with the eye centre
export function eyeGear(b, frame) {
	const q = eyeShape(b.eyeShape);
	const L = typeof b.lashStyle === 'string' ? { s: b.lashStyle } : b.lashStyle;
	const size = b.irisSize || 0;
	if (!q && !(L && L.s !== 'full') && !size) return null;
	return {
		key: 'eyes',
		make: (J, B, list) => {
			const F = frame(B);
			const W = B.prims.find(p => /EyeWhite/.test(p.name));
			const w = [9, -9, 9, -9];
			for (let i = 0; i < W.n; i++) {
				const x = W.pos[i * 3];
				const y = W.pos[i * 3 + 1];
				if (x < 0) continue;
				w[0] = min(w[0], x);
				w[1] = max(w[1], x);
				w[2] = min(w[2], y);
				w[3] = max(w[3], y);
			}
			const cx = (w[0] + w[1]) / 2;
			const cy = (w[2] + w[3]) / 2;
			const hw = (w[1] - w[0]) / 2;
			const hh = (w[3] - w[2]) / 2;
			const ix = Object.fromEntries(B.names.map((n, i) => [name(n), i]));
			const S = q?.S;
			const a = q?.a ?? 0;
			const bake = S
				? Object.entries(S.bake)
						.filter(([k]) => ix[k] !== undefined)
						.map(([k, v]) => [ix[k], v * a])
				: [];
			// the bend of the lid line: outer and inner corners, middle of the upper and lower lid
			const bend = S
				? ([x, y, z]) => {
						const s = x < 0 ? -1 : 1;
						const u = (abs(x) - cx) / hw;
						const v = (y - cy) / hh;
						const near = 1 - smooth(1.15, 2.0, hypot(u * 0.92, v * 0.8));
						if (!near || z < F.ez - 0.05) return [x, y, z];
						const [o, i, t, d] = S.line;
						const c = Math.exp(-u * u * 1.6);
						const dy =
							(o * smooth(0.1, 1.05, u) +
								i * smooth(0.1, 1.05, -u) +
								t * c * smooth(-0.1, 0.7, v) +
								d * c * smooth(0.1, -0.7, v)) *
							hh *
							a;
						return [x + s * u * hw * (S.wide || 0) * a * near, y + dy * near, z];
					}
				: v => v;
			for (const p of list) {
				if (p.key !== 'body' || !PART.test(p.name) || (/Face_00_SKIN/.test(p.name) && p.n < 400)) continue;
				const P = p.pos;
				const n = p.n;
				const iris = /Iris|Highlight/.test(p.name);
				const D0 = p.morphs;
				if (iris) {
					const k = (S ? lerp(1, S.iris, min(1, a)) : 1) * (1 + size * 0.22);
					const m = [0, 0, 0, 0];
					for (let i = 0; i < n; i++)
						if (P[i * 3] > 0) {
							m[0] += P[i * 3];
							m[1] += P[i * 3 + 1];
							m[3]++;
						}
					for (let i = 0; i < n; i++) {
						const c = (sign(P[i * 3]) * m[0]) / m[3];
						P[i * 3] = c + (P[i * 3] - c) * k;
						P[i * 3 + 1] =
							m[1] / m[3] + (P[i * 3 + 1] - m[1] / m[3]) * k + (S ? S.line[2] * 0.22 * hh * a : 0);
					}
					continue;
				}
				if (!S) continue;
				const Q = P.slice();
				const base = new Float32Array(n * 3);
				for (const [k, v] of bake) {
					const d = D0[k];
					for (let i = 0; i < n * 3; i++) base[i] += d[i] * v;
				}
				for (let i = 0; i < n; i++) {
					const e = i * 3;
					const r = bend([Q[e] + base[e], Q[e + 1] + base[e + 1], Q[e + 2] + base[e + 2]]);
					P[e] = r[0];
					P[e + 1] = r[1];
					P[e + 2] = r[2];
				}
				// closed lids end where they always did; the other lid poses play on top, a little quieter
				p.morphs = D0.map((d, k) => {
					const nm = name(B.names[k]);
					const shut = /^eye_(close|joy)/.test(nm);
					const eye = /^eye_/.test(nm);
					const one = /_(l|r)$/.exec(nm)?.[1];
					if (!eye) return d;
					let any = false;
					for (let i = 0; i < d.length && !any; i++) any = d[i] !== 0;
					if (!any) return d;
					const o = new Float32Array(n * 3);
					for (let i = 0; i < n; i++) {
						const e = i * 3;
						if (one && (one === 'l') !== Q[e] > 0) continue;
						if (shut)
							for (let c = 0; c < 3; c++)
								o[e + c] =
									d[e + c] || base[e + c] || P[e + c] !== Q[e + c] ? Q[e + c] + d[e + c] - P[e + c] : 0;
						else for (let c = 0; c < 3; c++) o[e + c] = d[e + c] * 0.8;
					}
					return o;
				});
			}
			if (L) lashes(list, B, L, { cx, cy, hw, hh });
			return [];
		},
	};
}
// Lashes are reshaped from the ones on the model, so they follow every lid movement
function lashes(list, B, L, { cx, cy, hw, hh }) {
	const lash = list.find(p => p.key === 'body' && /Eyelash/.test(p.name));
	const line = list.find(p => p.key === 'body' && /Eyeline/.test(p.name));
	if (!lash) return;
	if (/none|light|bold/.test(L.s)) lash.idx = [];
	const src = B.prims.find(p => /Eyelash/.test(p.name));
	const sl = B.prims.find(p => /Eyeline/.test(p.name));
	const from = (p, s, f) => {
		for (let i = 0; i < p.n; i++) {
			const e = i * 3;
			const x = s.pos[e];
			const g = sign(x) || 1;
			const u = (abs(x) - cx) / hw;
			const v = (s.pos[e + 1] - cy) / hh;
			const d = f(u, v);
			if (!d) continue;
			p.pos[e] += g * d[0];
			p.pos[e + 1] += d[1];
			p.pos[e + 2] += d[2] || 0;
		}
	};
	const k = (L.len ?? 0) * 0.5 + 1;
	const t = (L.thick ?? 0) * 0.5 + 1;
	const up = (u, v) => smooth(0.0, 0.5, v);
	if (L.s === 'winged') {
		from(lash, src, (u, v) => {
			const o = smooth(0.35, 1.25, u);
			return [o * hw * 0.22 * k, o * o * hh * 0.4 * k];
		});
		line &&
			from(line, sl, (u, v) => {
				const o = smooth(0.55, 1.2, u) * up(u, v);
				return [o * hw * 0.16 * k, o * hh * 0.22 * k];
			});
	}
	if (L.s === 'spiky')
		from(lash, src, (u, v) => {
			const r = hypot(u, v);
			const o = smooth(0.95, 1.25, r);
			return [(u / r) * o * hw * 0.16 * k, (v / r) * o * hh * 0.26 * k];
		});
	if (L.s === 'doll')
		from(lash, src, (u, v) => {
			const r = hypot(u, v);
			const o = smooth(0.92, 1.25, r);
			return [(u / r) * o * hw * 0.12 * k, (v / r) * o * hh * (v < 0 ? 0.34 : 0.22) * k];
		});
	if (L.s === 'down')
		from(lash, src, (u, v) => {
			const o = smooth(0.45, 1.2, u);
			return [o * hw * 0.14 * k, -o * hh * 0.3 * k];
		});
	// line weight: the outer edge of the upper line moves, the lid edge stays
	const wgt = { light: -0.34, bold: 0.46, none: -0.2 }[L.s] ?? 0;
	const wt = wgt + (t - 1) * 0.8;
	if (line && wt)
		from(line, sl, (u, v) => {
			const r = hypot(u, v * 0.92);
			const o = smooth(1.0, 1.32, r) * up(u, v);
			return o ? [0, o * hh * 0.26 * wt] : null;
		});
}
