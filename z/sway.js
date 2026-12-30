// Loose cloth and danglers
import { layGrid } from './cloth.js';
import { breathe } from './memo.js';
const B = 'J_Bip_';
const TAU = Math.PI * 2;
const { abs, min, max, hypot, atan2, sin, cos, floor, round, sqrt, PI } = Math;
const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => {
	const t = cl((v - a) / (b - a || 1e-9));
	return t * t * (3 - 2 * t);
};

export const CLOTH = [
	{ n: 'cotton', hz: 2.3, damp: 0.38, bend: 1, follow: 0.84, flare: 1, sag: 0.5 },
	{ n: 'denim', hz: 3.6, damp: 0.72, bend: 0.42, follow: 0.95, flare: 0.35, sag: 0.3 },
	{ n: 'leather', hz: 1.75, damp: 0.52, bend: 0.62, follow: 0.95, flare: 0.3, sag: 0.7 },
	{ n: 'vinyl', hz: 2.8, damp: 0.48, bend: 0.68, follow: 0.92, flare: 0.5, sag: 0.5 },
	{ n: 'satin', hz: 1.25, damp: 0.42, bend: 1.45, follow: 0.7, flare: 1.8, sag: 0.6 },
	{ n: 'knit', hz: 1.95, damp: 0.58, bend: 0.85, follow: 0.9, flare: 0.6, sag: 0.7 },
	{ n: 'quilt', hz: 3.0, damp: 0.7, bend: 0.42, follow: 0.95, flare: 0.3, sag: 0.2 },
	{ n: 'metal', hz: 5.0, damp: 0.3, bend: 0.16, follow: 1, flare: 0, sag: 0 },
	{ n: 'sheer', hz: 1.35, damp: 0.46, bend: 1.35, follow: 0.72, flare: 1.6, sag: 0.5 },
];
const FUR = { hz: 3.3, damp: 0.34, bend: 1, follow: 0.92, flare: 0.4, sag: 0 };

export const LOOSE = {
	on: 1,
	sheets: ['cape', 'skirt', 'longskirt', 'dress', 'coat', 'panel'],
	skip: null,
	amount: 0.5,
}; // 0 builds characters without any of this, to compare
// av: { list, J, par, springs, cfg }
const LIVE = new WeakMap(); // which points a mesh really uses, kept as long as its triangles are the same
export async function swayParts(av) {
	const t = performance.now();
	const r = await setUp(av);
	LOOSE.ms = performance.now() - t;
	return r;
}
async function setUp(av) {
	const { list, J, par, springs, cfg } = av;
	if (!LOOSE.on || cfg.sway === 0 || cfg.lite) return null;
	const at = n => J[B + n];
	const need = [
		'C_Hips',
		'C_Spine',
		'C_Chest',
		'C_UpperChest',
		'C_Neck',
		'C_Head',
		'L_UpperLeg',
		'L_LowerLeg',
		'L_Foot',
		'L_UpperArm',
		'L_LowerArm',
		'L_Hand',
	];
	if (need.some(n => !at(n))) return null;
	const k = at('C_Head')[1] / 1.32;
	const hip = at('C_Hips');
	const uc = at('C_UpperChest');
	const neck = at('C_Neck');
	const head = at('C_Head');
	const crotch = at('L_UpperLeg')[1];
	const z0 = y => mix(hip[2], uc[2], cl((y - hip[1]) / (uc[1] - hip[1])));
	const fab = key => CLOTH[cfg.look?.[key]?.det?.[2] | 0] || CLOTH[0];
	const cloth = list.filter(
		p => p.n && p.idx.length && p.kind !== 'hair' && p.key !== 'body' && p.kind !== 'face',
	);
	const worn = r => cloth.filter(p => r.test(p.key) && p.kind === 'cloth' && p.space !== 'head');
	const done = { joints: 0 };
	const top1 = (p, v) => {
		let b = 0;
		let w = -1;
		for (let e = v * 4; e < v * 4 + 4; e++)
			if (p.sw[e] > w) {
				w = p.sw[e];
				b = p.si[e];
			}
		return b;
	};
	const strong = p => {
		const c = p.swTop;
		if (c && c.si === p.si) return c.b;
		const b = new Uint16Array(p.n);
		for (let v = 0; v < p.n; v++) b[v] = top1(p, v);
		p.swTop = { si: p.si, b };
		return b;
	};
	const boneOf = (p, v) => p.ids[strong(p)[v]] || ''; // the strongest bone of every point, worked out once a part
	const on1 = (rx, p, v) => {
		const n = boneOf(p, v);
		const m = (rx.seen ||= new Map());
		let y = m.get(n);
		if (y === undefined) m.set(n, (y = rx.test(n)));
		return y;
	};
	const live = p => {
		let l = LIVE.get(p.idx);
		if (!l || l.length !== p.n) {
			l = new Uint8Array(p.n);
			for (const v of p.idx) l[v] = 1;
			LIVE.set(p.idx, l);
		}
		return l;
	};
	// a joint, its tip, and how it swings
	const TRUNK = { [B + 'C_Spine']: 0.5 };
	const RUFF = { [B + 'C_Neck']: 0.7, [B + 'L_Shoulder']: 0.6, [B + 'R_Shoulder']: 0.6 };
	const joint = (tag, parent, a, tips, S, o) => {
		if (LOOSE.skip?.test(tag)) o = { ...o, bend: 0.0001, sag: 0 };
		const ids = [];
		let prev = parent;
		[a, ...tips.slice(0, -1)].forEach((q, i) => {
			const id = `sw:${tag}${i ? '.' + i : ''}:${parent}`;
			J[id] = q;
			par[id] = prev;
			prev = id;
			ids.push(id);
		});
		const e = ids[ids.length - 1] + '_end';
		J[e] = tips[tips.length - 1];
		par[e] = prev;
		const L = hypot(...tips[tips.length - 1].map((v, i) => v - a[i]));
		done.joints += ids.length;
		springs.push({
			bones: [ids[0]],
			stiff: 0.5,
			drag: 0,
			grav: 0,
			what: 'sway',
			key: o.key || 'sway',
			sway: 1,
			hz: (o.hz || S.hz) * (o.fast || 1),
			damp: max(0.55, o.damp ?? S.damp),
			bend: max(0.0001, o.bend * LOOSE.amount),
			ride: { follow: o.follow ?? S.follow, firm: o.firm ?? 2.5, carry: o.carry || 0 },
			sag: (o.sag || 0) * LOOSE.amount,
			flare: (o.flare ?? 1) * S.flare * LOOSE.amount,
			wall: o.n ? [o.n, o.room ?? 0.004] : null,
			light: 1,
		});
		return { ids, a, L };
	};

	const edit = p => {
		if (p.swOwn) return;
		p.swOwn = 1;
		p.ids = p.ids.slice();
		p.si = Uint16Array.from(p.si);
		p.sw = Float32Array.from(p.sw);
		let m = 0;
		for (let e = 0; e < 4 && e < p.sw.length; e++) m += p.sw[e];
		p.swUnit = m > 2 ? m : 1;
	};
	const slot = (p, id) => {
		let i = p.ids.indexOf(id);
		if (i < 0) i = p.ids.push(id) - 1;
		return i;
	};

	const give = (p, v, f, js, take) => {
		if (f < 0.01) return;
		edit(p);
		const o = v * 4;
		const add = js.filter(q => q[1] > 0.05);
		const t = add.reduce((s, q) => s + q[1], 0);
		if (!t) return;
		const from = par[add[0][0]];
		const root = (id => {
			while (/^sw:/.test(id)) id = par[id];
			return id;
		})(from);
		const sum = p.sw[o] + p.sw[o + 1] + p.sw[o + 2] + p.sw[o + 3] || 1;
		const all = [];
		let got = 0;
		for (let e = 0; e < 4; e++) {
			const w = p.sw[o + e] / sum;
			if (!w) continue;
			const n = p.ids[p.si[o + e]];
			const g = w * f * (n === from || n === root ? 1 : take?.[n] || 0);
			got += g;
			if (w - g > 0.004) all.push([p.si[o + e], w - g]);
		}
		if (got < 0.01) return;
		for (const [id, w] of add) all.push([slot(p, id), (w / t) * got]);
		all.sort((x, y) => y[1] - x[1]);
		all.length = min(4, all.length);
		const s = all.reduce((x, q) => x + q[1], 0);
		for (let e = 0; e < 4; e++) {
			p.si[o + e] = all[e]?.[0] || 0;
			p.sw[o + e] = ((all[e]?.[1] || 0) / s) * p.swUnit;
		}
		if (p.swTop?.si === p.si) p.swTop.b[v] = top1(p, v);
	};

	const NA = 24;
	const DY = 0.02 * k;
	const rows = r => new Float32Array(NA * 110);
	const cell = (y, a) => cl(round(y / DY), 0, 109) * NA + (round((((a / TAU) % 1) + 1) * NA) % NA);
	const look = (T, y, a) => {
		const q = ((((a / TAU) % 1) + 1) % 1) * NA;
		const i = floor(q);
		const f = cl(y / DY, 0, 108.99);
		const j = floor(f);
		const g = (r, c) => T[r * NA + (c % NA)];
		return mix(mix(g(j, i), g(j, i + 1), q - i), mix(g(j + 1, i), g(j + 1, i + 1), q - i), f - j);
	};
	const ARM = /Arm|Hand|Index|Middle|Ring|Little|Thumb/;
	const LEG = /Leg|Foot|Toe/;
	const body = rows();
	const skins = list.filter(p => p.key === 'body' && p.kind === 'skin');
	const fill = (T, p, skip) => {
		const L = live(p);
		const X = p.pos;
		for (let v = 0; v < p.n; v++) {
			if (!L[v] || skip.test(boneOf(p, v))) continue;
			const c = cell(X[v * 3 + 1], atan2(X[v * 3], X[v * 3 + 2] - z0(X[v * 3 + 1])));
			const r = hypot(X[v * 3], X[v * 3 + 2] - z0(X[v * 3 + 1]));
			if (r > T[c]) T[c] = r;
		}
		return T;
	};
	const close = T => {
		for (let r = 0; r < 110; r++) {
			const c = T.slice(r * NA, r * NA + NA);
			if (!c.some(v => v)) continue;
			for (let b = 0; b < NA; b++)
				if (!c[b])
					for (let d = 1; d < NA / 2; d++) {
						const v = max(c[(b + d) % NA], c[(b - d + NA) % NA]);
						if (v) {
							T[r * NA + b] = v;
							break;
						}
					}
		}
		return T;
	};
	for (const p of skins) fill(body, p, ARM);
	const under = body.slice();
	for (const p of worn(/^(legs|tights)$/))
		if (!springs.some(s => s.key === p.key)) fill(under, p, /Hand|Arm|LowerLeg|Foot/);
	close(body);
	close(under);

	const ts = springs.filter(s => /^tail/.test(s.what || '') && s.bones.length);
	const tail = ts.length
		? { y: max(...ts.map(s => J[s.bones[0]][1])), r: min(0.07, max(...ts.map(s => s.thick?.[0] ?? 0.04))) }
		: null;
	const sheets = [];
	const gone = new Set();
	for (const s of LOOSE.sheets ? springs.slice() : []) {
		if (s.sway || s.bones.length < 4 || !/flap|pleat|skirt|ruffle|dress|cape|cloak/i.test(s.what || ''))
			continue;
		const g = layGrid(
			{
				tail,
				only: LOOSE.sheets,
				gone,
				list,
				J,
				par,
				k,
				z0,
				crotch,
				live,
				edit,
				slot,
				boneOf,
				fabric: key => cfg.look?.[key]?.det?.[2] | 0,
			},
			s,
			sheets.length,
		);
		if (g) {
			sheets.push(g);
			springs.splice(springs.indexOf(s), 1);
			for (const p of list) p.swTop = null;
			await breathe();
		}
	}
	for (const s of springs)
		if (!s.sway) {
			const keep = b => {
				gone.delete(b);
				for (const id in par) if (par[id] === b) keep(id);
			};
			s.bones.forEach(keep);
		}
	if (gone.size) {
		const up = id => {
			while (gone.has(id)) id = par[id];
			return id;
		};
		for (const p of list)
			if (p.ids?.some(i => gone.has(i))) p.ids = p.ids.map(i => (gone.has(i) ? up(i) : i));
	}
	for (const id of gone) {
		delete J[id];
		delete par[id];
	}
	done.sheets = sheets;

	const trunk = worn(/^(top|outer)$/).sort((a, b) => (a.layer || 4) - (b.layer || 4));
	if (trunk.length && !sheets.some(s => s.key === trunk[trunk.length - 1].key)) hems();
	function hems() {
		const PR = list.filter(q => q.presses);
		const top = trunk[trunk.length - 1];
		const S = fab(top.key);
		const belt = list.find(p => p.cinch)?.cinch;
		const N = 8;
		const col = [];
		const T = trunk.map(p => {
			const out = rows();
			const low = new Float32Array(NA).fill(9);
			const L = live(p);
			const X = p.pos;
			fill(out, p, ARM);
			let mid = 0;
			for (let v = 0; v < p.n; v++) {
				if (!L[v] || ARM.test(boneOf(p, v))) continue;
				const x = X[v * 3];
				const y = X[v * 3 + 1];
				const a = atan2(x, X[v * 3 + 2] - z0(y));
				const i = round((((a / TAU) % 1) + 1) * NA) % NA;
				if (y < low[i]) low[i] = y;
				if (abs(a) < 0.1 && y < uc[1] - 0.1 * k && y > crotch) mid++;
			}
			return { p, out: close(out), low, open: mid < 6 };
		});
		const O = T[T.length - 1];
		const lowAt = (t, a) => {
			const i = round((((a / TAU) % 1) + 1) * NA) % NA;
			return min(t.low[i], t.low[(i + 1) % NA], t.low[(i + NA - 1) % NA]);
		};
		for (let i = 0; i < N; i++) {
			const a = ((i + 0.5) / N) * TAU;
			const front = cos(a) > 0.8;
			const yt = max(lowAt(O, a), crotch - 0.03 * k);
			const free = O.open && front;
			const ya = min(
				belt && !O.open ? belt[0] - (belt[1] || 0.02) : 9,
				free ? mix(at('C_Chest')[1], uc[1], 0.75) : mix(at('C_Spine')[1], at('C_Chest')[1], 0.75),
			);
			const L = ya - yt;
			if (L < 0.05 * k) {
				col.push(null);
				continue;
			}
			const y1 = yt + 0.012;
			const ro = look(O.out, y1, a);
			const room = max(
				0,
				ro - max(look(under, y1, a), T.length > 1 && lowAt(T[0], a) < y1 ? look(T[0].out, y1, a) : 0),
			);
			const rib =
				!free && look(O.out, yt + 0.012 * k, a) < look(O.out, yt + 0.055 * k, a) - 0.0015 * k ? 0.45 : 1;
			const loose = ss(0.004, 0.03, room / k);
			const n = [sin(a), 0, cos(a)];
			const P = y => {
				const r = look(O.out, y, a);
				return [n[0] * r, y, z0(y) + n[2] * r];
			};
			col.push({
				...joint('hem' + i, B + 'C_Hips', P(ya), [P(yt)], S, {
					key: O.p.key,
					n,
					room: room * 0.7,
					bend: S.bend * rib * mix(0.07, free ? 0.52 : 0.27, loose),
					fast: free ? 0.85 : rib < 1 ? 1.25 : 1,
					flare: free ? 0.8 : 0.7 * rib,
				}),
				ya,
				yt,
				loose,
				free,
			});
		}
		if (!col.some(Boolean)) return;
		for (const t of T) {
			const { p } = t;
			const L = live(p);
			const X = p.pos;
			const inner = t !== O ? 0.34 : 1;
			for (let v = 0; v < p.n; v++) {
				if (!L[v]) continue;
				const b = boneOf(p, v);
				if (ARM.test(b) || /Neck|Head|Shoulder/.test(b)) continue;
				const x = X[v * 3];
				const y = X[v * 3 + 1];
				const z = X[v * 3 + 2] - z0(y);
				const a = atan2(x, z);
				const q = (((((a / TAU) % 1) + 1) % 1) * N - 0.5 + N) % N;
				let i = floor(q);
				let u = q - i;
				if (O.open && i === N - 1) {
					if (x > 0) {
						i = 0;
						u = 0;
					} else u = 0;
				}
				const c = col[i % N];
				const d = col[(i + 1) % N];
				if (!c && !d) continue;
				const g = c && d ? null : c || d;
				const ya = g ? g.ya : mix(c.ya, d.ya, u);
				const yt = g ? g.yt : mix(c.yt, d.yt, u);
				const h = (ya - y) / (ya - yt);
				if (h <= 0) continue;
				const off = hypot(x, z) - look(body, y, a);
				const free = (c?.free && (u < 0.5 || !d)) || (d?.free && u >= 0.5);
				const f =
					ss(0, 0.55, h) *
					mix(ss(0.001, 0.014, off / k), 1, free ? 0.6 : 0) *
					(free ? 0.88 : 0.7) *
					inner *
					PR.reduce((m, q) => min(m, 1 - q.presses(a, y)), 1);
				give(
					p,
					v,
					f,
					[
						[c?.ids[0], c ? 1 - u : 0],
						[d?.ids[0], d ? u : 0],
					].filter(e => e[0]),
					TRUNK,
				);
			}
		}
	}

	const tube = (tag, parts, a, b, parent, from, lim) => {
		// a to b: the limb. from: where along it the cloth is still held
		const d = b.map((v, i) => v - a[i]);
		const Lb = hypot(...d);
		const u = d.map(v => v / Lb);
		const on = (X, v) => {
			const q = [X[v * 3] - a[0], X[v * 3 + 1] - a[1], X[v * 3 + 2] - a[2]];
			const t = q[0] * u[0] + q[1] * u[1] + q[2] * u[2];
			return [t, sqrt(max(0, q[0] * q[0] + q[1] * q[1] + q[2] * q[2] - t * t))];
		};
		const side = a[0] > 0 ? 1 : -1;
		const rx = new RegExp(`${side > 0 ? 'L' : 'R'}_(${lim})`);
		let end = 0;
		const ps = parts.slice().sort((p, q) => (p.layer || 4) - (q.layer || 4));
		const p = ps[ps.length - 1];
		if (!p) return;
		const X = p.pos;
		const L = live(p);
		for (let v = 0; v < p.n; v++)
			if (L[v] && on1(rx, p, v)) {
				const [t, r] = on(X, v);
				if (r < 0.16 * k && t > end && t < Lb * 1.12) end = t;
			}
		if (end < Lb * (from + 0.22)) return;
		const near = (P, lo) => {
			const r = [];
			for (const q of [].concat(P)) {
				const Y = q.pos;
				const l = live(q);
				for (let v = 0; v < q.n; v++) {
					if (!l[v] || !on1(rx, q, v)) continue;
					const [t, s] = on(Y, v);
					if (t > end - 0.035 * k && t < end + (lo ? 0.01 : 0.02) * k && s < 0.16 * k) r.push(s);
				}
			}
			r.sort((m, n) => m - n);
			return r.length > 5 ? r : null;
		};
		const hem = near(p);
		const limb = near(skins, 1);
		if (!hem || !limb) return;
		const gap = hem[floor(hem.length * 0.5)] - limb[floor(limb.length * 0.8)];
		if (gap < 0.006 * k) return;
		// a wide sleeve that hangs to one side of the arm swings about the arm like a pendulum
		{
			let n = 0;
			let reach = 0;
			const c = [0, 0, 0];
			for (let v = 0; v < p.n; v++) {
				if (!L[v] || !on1(rx, p, v)) continue;
				const [t] = on(X, v);
				if (t < end * 0.55) continue;
				n++;
				for (let i = 0; i < 3; i++) c[i] += X[v * 3 + i] - a[i] - u[i] * t;
			}
			const o = c.map(v => v / (n || 1));
			const l = hypot(...o);
			if (l > 0.026 * k) {
				const dn = o.map(v => v / l);
				const S = fab(p.key);
				const at0 = end * 0.62;
				const A = u.map((v, i) => a[i] + v * at0);
				for (let v = 0; v < p.n; v++)
					if (L[v] && on1(rx, p, v))
						reach = max(
							reach,
							(X[v * 3] - A[0]) * dn[0] + (X[v * 3 + 1] - A[1]) * dn[1] + (X[v * 3 + 2] - A[2]) * dn[2],
						);
				const j = joint(tag, B + parent, A, [A.map((v, i) => v + dn[i] * reach)], S, {
					key: p.key,
					bend: 0.42 * cl(S.bend, 0.4, 1.2),
					sag: 0,
					fast: 0.85,
					firm: 2,
					flare: 0,
				});
				for (let v = 0; v < p.n; v++) {
					if (!L[v] || !on1(rx, p, v)) continue;
					const h = (X[v * 3] - A[0]) * dn[0] + (X[v * 3 + 1] - A[1]) * dn[1] + (X[v * 3 + 2] - A[2]) * dn[2];
					const [t] = on(X, v);
					give(p, v, ss(0.035 * k, reach * 0.75, h) * ss(0, end * 0.4, t) * 0.9, [[j.ids[0], 1]]);
				}
				return;
			}
		}
		const S = fab(p.key);
		const s0 = Lb * from;
		const A = u.map((v, i) => a[i] + v * s0);
		const E = u.map((v, i) => a[i] + v * end);
		const len = end - s0;
		const bend = min(0.24, (gap * 0.75) / len) * cl(S.bend, 0.3, 1.15);
		const j = joint(tag, B + parent, A, [E], S, {
			key: p.key,
			bend,
			sag: bend * 0.5 * S.sag,
			firm: 1.5,
			flare: 0,
		});
		for (const q of ps) {
			const Y = q.pos;
			const l = live(q);
			const w = q === p ? 0.92 : 0.3;
			for (let v = 0; v < q.n; v++) {
				if (!l[v] || !on1(rx, q, v)) continue;
				const [t, r] = on(Y, v);
				if (t < s0 || r > 0.17 * k) continue;
				give(q, v, ss(0, 0.6, (t - s0) / len) * w, [[j.ids[0], 1]]);
			}
		}
	};
	for (const s of ['L', 'R']) {
		const g = n => at(s + '_' + n);
		const arms = worn(/^(top|outer)$/).filter(p => {
			const l = live(p);
			for (let v = 0; v < p.n; v += 7)
				if (l[v] && new RegExp(s + '_(Upper|Lower)Arm').test(boneOf(p, v))) return 1;
		});
		tube('fore' + s, arms, g('LowerArm'), g('Hand'), s + '_LowerArm', 0.3, 'LowerArm|Hand');
		if (!J[`sw:fore${s}:${B}${s}_LowerArm`])
			tube('arm' + s, arms, g('UpperArm'), g('LowerArm'), s + '_UpperArm', 0.25, 'UpperArm|Shoulder');
		const legs = worn(/^(legs|socks)$/).filter(
			p =>
				(!p.one || p.one === (s === 'L' ? 1 : -1)) /* z/sides.js: a piece for one side only */ &&
				!springs.some(q => q.key === p.key && /flap|pleat|skirt|ruffle/i.test(q.what)),
		);
		tube('shin' + s, legs, g('LowerLeg'), g('Foot'), s + '_LowerLeg', 0.36, 'LowerLeg|Foot|Toe');
		if (!J[`sw:shin${s}:${B}${s}_LowerLeg`])
			tube('thigh' + s, legs, g('UpperLeg'), g('LowerLeg'), s + '_UpperLeg', 0.3, 'UpperLeg|LowerLeg');
	}

	const pieces = p => {
		if (p.swPcs) return p.swPcs;
		const N = p.n;
		const X = p.pos;
		const I = p.idx;
		const up = Int32Array.from({ length: N }, (_, i) => i);
		const f = i => {
			while (up[i] !== i) i = up[i] = up[up[i]];
			return i;
		};
		const seen = new Map();
		const L = live(p);
		for (let v = 0; v < N; v++) {
			if (!L[v]) continue;
			const h =
				(round(X[v * 3] * 4e3) * 73856093) ^
				(round(X[v * 3 + 1] * 4e3) * 19349663) ^
				(round(X[v * 3 + 2] * 4e3) * 83492791);
			const o = seen.get(h);
			if (o === undefined) seen.set(h, v);
			else if (hypot(X[o * 3] - X[v * 3], X[o * 3 + 1] - X[v * 3 + 1], X[o * 3 + 2] - X[v * 3 + 2]) < 6e-4)
				up[f(v)] = f(o);
		}
		for (let i = 0; i < I.length; i += 3) {
			up[f(I[i])] = f(I[i + 1]);
			up[f(I[i + 1])] = f(I[i + 2]);
		}
		const G = new Map();
		for (let v = 0; v < N; v++) {
			if (!L[v]) continue;
			const r = f(v);
			let g = G.get(r);
			if (!g) G.set(r, (g = { v: [], lo: [9, 9, 9], hi: [-9, -9, -9] }));
			g.v.push(v);
			for (let c = 0; c < 3; c++) {
				g.lo[c] = min(g.lo[c], X[v * 3 + c]);
				g.hi[c] = max(g.hi[c], X[v * 3 + c]);
			}
		}
		return (p.swPcs = [...G.values()].map(measure).sort((a, b) => b.v.length - a.v.length));
	};
	const measure = g => {
		g.s = g.hi.map((v, i) => v - g.lo[i]);
		g.c = g.hi.map((v, i) => (v + g.lo[i]) / 2);
		return g;
	};
	const join = (l, d) => {
		const out = [];
		for (const g of l) {
			const hit = out.filter(o => [0, 1, 2].every(i => g.lo[i] < o.hi[i] + d && g.hi[i] > o.lo[i] - d));
			const n = { v: [...g.v], lo: [...g.lo], hi: [...g.hi] };
			for (const h of hit) {
				n.v.push(...h.v);
				for (let i = 0; i < 3; i++) {
					n.lo[i] = min(n.lo[i], h.lo[i]);
					n.hi[i] = max(n.hi[i], h.hi[i]);
				}
				out.splice(out.indexOf(h), 1);
			}
			out.push(measure(n));
		}
		return out;
	};
	const parentOf = (p, g) => {
		const c = {};
		for (const v of g.v) {
			const b = boneOf(p, v);
			c[b] = (c[b] || 0) + 1;
		}
		return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
	};
	const out = (x, y, z) => {
		const l = hypot(x, z - z0(y)) || 1;
		return [x / l, 0, (z - z0(y)) / l];
	};
	const swing = (p, g, tag, ids, a, dir, L, share = 1, ease = 0.25) => {
		const X = p.pos;
		for (const v of g.v) {
			const t =
				((X[v * 3] - a[0]) * dir[0] + (X[v * 3 + 1] - a[1]) * dir[1] + (X[v * 3 + 2] - a[2]) * dir[2]) / L;
			const f = ss(0, ease, t) * share;
			if (f <= 0) continue;
			if (ids.length > 1) {
				const u = ss(0.35, 0.65, t);
				give(p, v, f, [
					[ids[0], 1 - u],
					[ids[1], u],
				]);
			} else give(p, v, f, [[ids[0], 1]]);
		}
	};
	// hoods lying on the back, drawstrings and tassels
	for (const p of trunk) {
		const l = pieces(p);
		l.forEach((g, i) => {
			if (
				i &&
				g.s[0] > 0.14 * k &&
				g.c[1] > uc[1] &&
				g.lo[2] < z0(g.c[1]) - look(body, uc[1], PI) - 0.025 * k &&
				g.hi[1] < head[1] + 0.06 * k
			) {
				const y1 = g.lo[1] + 0.03 * k;
				const a = [0, min(g.hi[1], neck[1]), z0(neck[1]) - 0.045 * k];
				const e = [0, y1, g.lo[2] + 0.02 * k];
				const d = [0, e[1] - a[1], e[2] - a[2]];
				const L = hypot(...d);
				const S = fab(p.key);
				const j = joint('hood', B + 'C_UpperChest', a, [e], S, {
					key: p.key,
					n: [0, 0, -1],
					room: 0.006 * k,
					bend: 0.24 * cl(S.bend, 0.4, 1.2),
					flare: 1.2,
				});
				const X = p.pos;
				for (const v of g.v) {
					const back = z0(uc[1]) - look(body, uc[1], PI) * 0.55 - X[v * 3 + 2];
					give(p, v, ss(0, 0.085 * k, back) * 0.85, [[j.ids[0], 1]]);
				}
			}
		});
	}
	const thin = (p, g) =>
		g.s[1] > 0.045 * k && g.s[1] < 0.26 * k && max(g.s[0], g.s[2] * 0.45) < 0.03 * k && g.s[0] < g.s[1] * 0.5;
	for (const p of worn(/^(top|outer|belt|armour|legs)$/)) {
		const all = pieces(p);
		if (all.length > 60) continue;
		const long = all.filter((g, i) => i && thin(p, g) && !/Arm|Hand/.test(parentOf(p, g))).slice(0, 8);
		long.forEach((g, i) => {
			const small = all.filter(
				q =>
					q !== g &&
					q.s[1] < 0.03 * k &&
					abs(q.c[0] - g.c[0]) < 0.018 * k &&
					q.hi[1] > g.lo[1] - 0.012 * k &&
					q.c[1] < g.lo[1] + 0.012 * k,
			);
			const X = p.pos;
			const end = y => {
				let n = 0;
				const s = [0, 0, 0];
				for (const v of g.v)
					if (abs(X[v * 3 + 1] - y) < 0.012 * k) {
						n++;
						for (let c = 0; c < 3; c++) s[c] += X[v * 3 + c];
					}
				return n ? s.map(v => v / n) : null;
			};
			const a = end(g.hi[1] - 0.004);
			const m = end(g.c[1]);
			const e = end(g.lo[1] + 0.004);
			if (!a || !e) return;
			const L = hypot(...e.map((v, c) => v - a[c]));
			const two = m && L > 0.085 * k;
			const j = joint(`cord${p.key}${i}`, parentOf(p, g), a, two ? [m, e] : [e], fab(p.key), {
				key: p.key,
				hz: cl(0.55 / sqrt(L), 1.3, 3.4),
				damp: 0.16,
				follow: 0.975,
				bend: 0.4,
				firm: 2.2,
				n: out(...a),
				room: 0.003 * k,
				flare: 1.2,
			});
			const d = e.map((v, c) => (v - a[c]) / L);
			swing(p, g, '', j.ids, a, d, L, 1, 0.12);
			for (const q of small) for (const v of q.v) give(p, v, 1, [[j.ids[j.ids.length - 1], 1]]);
		});
	}
	// pouches, holsters and cases: a box that hangs from its top edge
	for (const p of worn(/^(belt|armour)$/)) {
		const near = join(
			pieces(p).filter(g => max(...g.s) < 0.2 * k),
			0.004 * k,
		)
			.filter(
				g =>
					g.s[1] > 0.045 * k &&
					g.s[1] < 0.2 * k &&
					min(g.s[0], g.s[2]) > 0.016 * k &&
					max(g.s[0], g.s[2]) < 0.16 * k,
			)
			.slice(0, 5);
		near.forEach((g, i) => {
			const n = out(...g.c);
			const a = [g.c[0], g.hi[1], g.c[2]];
			const e = [g.c[0], g.lo[1], g.c[2]];
			const j = joint(`bag${p.key}${i}`, parentOf(p, g), a, [e], CLOTH[2], {
				key: p.key,
				hz: 3.4,
				damp: 0.34,
				follow: 1,
				bend: 0.16,
				n,
				room: 0.003 * k,
				flare: 0.5,
			});
			swing(p, g, '', j.ids, a, [0, -1, 0], g.s[1], 1, 0.2);
		});
	}
	// fur collars, shawls and ruffs: the tips stir, the ring stays. Cowls bounce as one soft roll
	for (const p of worn(/^neck$/)) {
		if (springs.some(s => s.key === p.key && s.bones.length > 4)) continue;
		const l = pieces(p);
		const tuft = l.length > 24;
		if (/phones/.test(p.name)) {
			const all = join(l, 0.05 * k)[0];
			const a = [0, all.hi[1], all.lo[2] + 0.015];
			const e = [0, all.lo[1] + 0.02 * k, all.hi[2]];
			const d = e.map((v, c) => v - a[c]);
			const L = hypot(...d);
			const j = joint('phones', B + 'C_UpperChest', a, [e], CLOTH[7], {
				key: p.key,
				hz: 3.8,
				bend: 0.085,
				n: [0, 1, 0.3],
				room: 0.001,
				damp: 0.32,
				follow: 1,
			});
			swing(
				p,
				all,
				'',
				j.ids,
				a,
				d.map(v => v / L),
				L,
				1,
				0.35,
			);
			continue;
		}
		if (!tuft && l[0].s[1] > 0.25 * k) continue;
		const N = 6;
		const S = tuft ? FUR : fab(p.key);
		const X = p.pos;
		const L = live(p);
		let R = 0;
		let y0 = 0;
		let n = 0;
		let r0 = 9;
		for (const g of l)
			for (const v of g.v) {
				const r = hypot(X[v * 3], X[v * 3 + 2] - neck[2]);
				if (r > R) R = r;
				if (r < r0) r0 = r;
				y0 += X[v * 3 + 1];
				n++;
			}
		y0 /= n;
		const js = Array.from({ length: N }, (_, i) => {
			const a = ((i + 0.5) / N) * TAU;
			const q = r => [sin(a) * r, y0, neck[2] + cos(a) * r];
			return joint('ruff' + i, B + 'C_UpperChest', q(mix(r0, R, 0.15)), [q(R)], S, {
				key: p.key,
				bend: (tuft ? 0.26 : 0.13) * S.bend,
				n: [0, 1, 0],
				room: 0.004 * k,
				flare: 0.5,
				damp: tuft ? 0.3 : 0.5,
			});
		});
		for (const g of l) {
			let g0 = 9;
			if (tuft && g.v.length < 200)
				for (const v of g.v) g0 = min(g0, hypot(X[v * 3], X[v * 3 + 2] - neck[2]));
			else g0 = mix(r0, R, 0.35);
			for (const v of g.v) {
				if (!L[v]) continue;
				const x = X[v * 3];
				const z = X[v * 3 + 2] - neck[2];
				const r = hypot(x, z);
				const q = (((((atan2(x, z) / TAU) % 1) + 1) % 1) * N - 0.5 + N) % N;
				const i = floor(q);
				const u = q - i;
				give(
					p,
					v,
					ss(0, 0.05 * k, r - g0) * (tuft ? 0.9 : 0.5),
					[
						[js[i % N].ids[0], 1 - u],
						[js[(i + 1) % N].ids[0], u],
					],
					RUFF,
				);
			}
		}
	}
	// on the head: earrings, pom-poms, tall hats, brims, bows, cheek and crown fur
	const onHead = cloth.filter(p => p.space === 'head' && !springs.some(s => s.key === p.key && !s.sway));
	for (const p of onHead) {
		const l = pieces(p);
		const X = p.pos;
		const HB = B + 'C_Head';
		const ang = v => atan2(X[v * 3], X[v * 3 + 2] - head[2]);
		if (p.key === 'rings') {
			for (const s of [1, -1]) {
				const g = join(
					l.filter(q => q.c[0] * s > 0),
					0.02 * k,
				)[0];
				if (!g || g.s[1] < 0.012 * k) continue;
				const a = [g.c[0], g.hi[1], g.c[2]];
				const L = g.s[1];
				const j = joint('ring' + (s > 0 ? 'L' : 'R'), HB, a, [[g.c[0], g.lo[1], g.c[2]]], CLOTH[7], {
					key: p.key,
					hz: cl(0.52 / sqrt(L), 1.8, 3.6),
					damp: 0.11,
					follow: 0.985,
					bend: 0.85,
					firm: 1.2,
					n: [s, 0, 0],
					room: 0.004 * k,
				});
				swing(p, g, '', j.ids, a, [0, -1, 0], L, 1, 0.08);
			}
			continue;
		}
		if (p.kind !== 'cloth' || /fur|coat/.test(p.name + p.key)) {
			const tufts = l.filter(g => g.v.length < 400 && max(...g.s) < 0.14 * k && max(...g.s) > 0.022 * k);
			if (tufts.length < 4) continue;
			const sect = new Map();
			for (const g of tufts) {
				const key =
					(g.c[0] > 0.025 * k ? 'L' : g.c[0] < -0.025 * k ? 'R' : 'C') +
					(g.c[1] > head[1] + 0.13 * k ? 'T' : '');
				(sect.get(key) || sect.set(key, []).get(key)).push(g);
			}
			for (const [key, gs] of sect) {
				const c = [0, 1, 2].map(i => gs.reduce((s, g) => s + g.c[i], 0) / gs.length);
				const mid = [0, head[1] + 0.07 * k, head[2]];
				const d = c.map((v, i) => v - mid[i]);
				const Ld = hypot(...d) || 1;
				const n = d.map(v => v / Ld);
				const a = c.map((v, i) => v - n[i] * 0.03 * k);
				const e = c.map((v, i) => v + n[i] * 0.03 * k);
				const j = joint('tuft' + key, HB, a, [e], FUR, {
					key: p.key,
					bend: 0.3,
					n,
					room: 0.003 * k,
					damp: 0.28,
				});
				for (const g of gs) {
					let r0 = 9;
					let r1 = 0;
					const r = v => hypot(X[v * 3] - mid[0], X[v * 3 + 1] - mid[1], X[v * 3 + 2] - mid[2]);
					for (const v of g.v) {
						r0 = min(r0, r(v));
						r1 = max(r1, r(v));
					}
					for (const v of g.v)
						give(p, v, ss(0.15, 0.95, (r(v) - r0) / (r1 - r0 || 1)) * 0.9, [[j.ids[0], 1]]);
				}
			}
			continue;
		}
		if (p.key !== 'hat') continue;
		const all = l.reduce(
			(m, g) => ({ lo: m.lo.map((v, i) => min(v, g.lo[i])), hi: m.hi.map((v, i) => max(v, g.hi[i])) }),
			{ lo: [9, 9, 9], hi: [-9, -9, -9] },
		);
		const crown = head[1] + 0.215 * k;
		const wide = 0.125 * k;
		const tall = all.hi[1] - crown;
		const S = fab('hat');
		const main = l[0];
		const pom = l.find(
			(g, i) =>
				i &&
				g.lo[1] > crown - 0.03 * k &&
				max(...g.s) < 0.09 * k &&
				max(...g.s) > 0.022 * k &&
				g.v.length > 120,
		);
		if (pom) {
			const a = [pom.c[0], pom.lo[1], pom.c[2]];
			const j = joint('pom', HB, a, [[pom.c[0], pom.hi[1], pom.c[2]]], FUR, {
				key: 'hat',
				hz: 3.0,
				damp: 0.22,
				bend: 0.55,
				follow: 0.9,
				n: [0, 1, 0],
				room: 0.003,
			});
			swing(p, pom, '', j.ids, a, [0, 1, 0], pom.s[1], 1, 0.3);
		}
		const pair = l.filter(
			g =>
				g !== main &&
				abs(g.c[0]) > 0.028 * k &&
				max(...g.s) > 0.05 * k &&
				max(...g.s) < 0.16 * k &&
				g.v.length > 200,
		);
		if (abs(main.c[0]) > 0.028 * k) pair.push(main);
		if (pair.length === 2 && /bow/.test(p.name))
			for (const g of pair) {
				const s = sign(g.c[0]);
				const a = [s > 0 ? g.lo[0] : g.hi[0], g.c[1], g.c[2]];
				const e = [s > 0 ? g.hi[0] : g.lo[0], g.c[1], g.c[2]];
				const j = joint('bow' + (s > 0 ? 'L' : 'R'), HB, a, [e], fab('hat'), {
					key: 'hat',
					hz: 2.8,
					damp: 0.3,
					bend: 0.28,
					follow: 0.85,
					n: [0, 1, 0],
					room: 0.02 * k,
				});
				swing(p, g, '', j.ids, a, [s, 0, 0], g.s[0], 0.95, 0.5);
			}
		if (tall > 0.055 * k && !/crown|halo/.test(p.name)) {
			const c = main.hi[1] > crown ? main : l.find(g => g.hi[1] > crown + 0.05 * k) || main;
			const a = [0, crown - 0.01 * k, c.c[2]];
			const e = [c.c[0], all.hi[1], c.c[2]];
			const m = a.map((v, i) => mix(v, e[i], 0.5));
			const L = e[1] - a[1];
			const j = joint('peak', HB, a, [m, e], CLOTH[5], {
				key: 'hat',
				hz: 2.1,
				damp: 0.3,
				bend: 0.3,
				follow: 0.9,
			});
			for (const g of l) swing(p, g, '', j.ids, a, [0, 1, 0], L, 0.95, 0.5);
		}
		if (max(all.hi[0], -all.lo[0]) > wide + 0.03 * k) {
			const N = 6;
			const R = max(all.hi[0], -all.lo[0]);
			const y = all.lo[1] + 0.02 * k;
			const js = Array.from({ length: N }, (_, i) => {
				const a = ((i + 0.5) / N) * TAU;
				const q = r => [sin(a) * r, y, head[2] + cos(a) * r];
				return joint('brim' + i, HB, q(wide), [q(R)], CLOTH[5], {
					key: 'hat',
					hz: 2.6,
					damp: 0.3,
					bend: 0.2,
					follow: 0.85,
					n: [0, 1, 0],
					room: 0.02 * k,
					flare: 1.3,
				});
			});
			for (const g of l)
				for (const v of g.v) {
					if (X[v * 3 + 1] > crown) continue;
					const r = hypot(X[v * 3], X[v * 3 + 2] - head[2]);
					const f = ss(wide, mix(wide, R, 0.8), r) * 0.9;
					if (f < 0.01) continue;
					const q = (((((ang(v) / TAU) % 1) + 1) % 1) * N - 0.5 + N) % N;
					const i = floor(q);
					const u = q - i;
					give(p, v, f, [
						[js[i % N].ids[0], 1 - u],
						[js[(i + 1) % N].ids[0], u],
					]);
				}
		}
	}

	for (const s of springs) {
		if (s.sway || LOOSE.skip?.test('own')) continue;
		const what = s.what || '';
		const cape = /cape|scarf|cloak/i.test(what);
		const flap = /flap|pleat|skirt|ruffle|dress/i.test(what);
		if (!cape && !flap) continue;
		const S = fab(s.key);
		const kids = {};
		for (const id in par) (kids[par[id]] ||= []).push(id);
		s.light = 1;
		s.damp = max(0.6, S.damp);
		s.flare = S.flare * LOOSE.amount;
		if (cape) {
			s.hz = 1.15 * mix(1, S.hz / 2.2, 0.7);
			s.bend = 0.95 * LOOSE.amount * cl(S.bend, 0.5, 1.25);
			s.ride = { follow: S.follow * 0.86, firm: 1.3 };
			continue;
		}
		s.hz = S.hz * 0.95;
		s.bend = 0.42 * LOOSE.amount * cl(S.bend, 0.35, 1.3);
		s.ride = { carry: 0.45, follow: S.follow, firm: 2.2 };
		s.walls = {};
		const go = id => {
			const tip = J[(kids[id] || [])[0]];
			if (tip) {
				const right = /R_(Upper|Lower)Leg/.test(par[id] || '');
				const y = tip[1];
				const a = atan2(tip[0], tip[2] - z0(max(y, crotch)));
				const r = hypot(tip[0], tip[2] - z0(max(y, crotch)));
				const in0 = y > crotch - 0.06 * k ? look(under, y, a) : max(look(under, y, a) * 0.98, 0);
				s.walls[id] = [[sin(a), 0, cos(a)], cl((r - in0) * 0.4, 0.001, 0.008 * k)];
				for (const c of kids[id] || []) go(c);
			}
		};
		for (const b of s.bones) go(b);
	}
	for (const p of list) {
		delete p.swLive;
		delete p.swPcs;
		delete p.swOwn;
	}
	return done;
}
const sign = v => (v < 0 ? -1 : 1);
