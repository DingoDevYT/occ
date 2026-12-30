import { GLASS } from '../z/shade.js';
// Turns a saved character into what the engine draws
import * as THREE from 'three';
import { source, H } from '../z/avatar.js';
import { DESIGN } from '../z/gear.js';
import { iris, irisPic } from '../z/face.js';
import { of, unmade } from './catalog.js';
import { coatOf } from '../z/hero.js';
import { fxShape } from '../z/magic.js';
import { skinShade } from '../z/shade.js';
import { hairLook, mane } from '../z/hair.js';
import { shelf, wear } from '../z/canvas.js';
import { toned, nailOf, nailLook } from '../z/makeup.js';
import { watch, depText } from '../z/memo.js';
import { tone, mix, light } from './colour.js';
import { KITSLOTS, kitOf, applyKit } from '../z/muzzle.js';
import { wearPlaced } from '../z/placed.js';
import { wearStrips } from '../z/strips.js';
import { wearShapes } from '../z/solids.js';
import { panelGear, panelDyes, isTier } from '../z/panels.js';
import { WEARFN } from '../z/gear.js';
export const KITREAD = {}; // filled by parts.js: how each kit slot's choices are read
// What keeps the lap closed on the way down to the floor and up again (z/footwork.js, door)
const TROUSERS =
	/^(straight|slim|baggy|jogger|cargo|flare|pyjama|capri|shorts|short|harem|hakama|dungarees)$/;
export const make = async C => {
	const h = await (await import('../z/hero.js')).Hero.make(await toHero(structuredClone(C)));
	h.trousers = TROUSERS.test(C.legs?.s);
	h.tailOwn = C.tail?.s === 'own' ? C.tail.o : null;
	if (C.placed?.length) wearPlaced(h, C.placed);
	h.ownParts = C.parts || [];
	if (C.strips?.length) wearStrips(h, C.strips);
	if (C.shapes?.length) wearShapes(h, C.shapes, undefined, C.parts || []);
	return h;
};
export const paint = async (hero, C) => {
	hero.tinted = 1;
	if ((await repaint(hero, C)) === false) throw new Error('needs a rebuild');
}; // the page then builds it anew
import { entry, oneSide } from '../z/sides.js';
export const BUILD = {}; // slot id -> (choice, J, whole character) => { parts, gear, look }
const memo = new Map();
const once = (k, f) => {
	let v = memo.get(k);
	if (!v) {
		if (memo.size > 60) {
			const [a, b] = memo.entries().next().value;
			b.dispose?.();
			memo.delete(a);
		}
		memo.set(k, (v = f()));
	}
	return v;
};
const irisSpec = e => ({
	...e,
	c: [mix(tone(e.c[0])[0], '#12060c', 0.45), e.c[0], e.c[1]],
	c2: e.c2 && [mix(tone(e.c2[0])[0], '#12060c', 0.45), e.c2[0], e.c2[1]],
});
const irises = shelf(5);
export const irisOf = e => irises(JSON.stringify(e), () => iris(irisSpec(e)));
export const irisDraw = (e, g, ...at) => irisPic(irisSpec(e), g, ...at);
export const cached = once;
// Two of the sample hairs come with cat ears modelled in
const bald = new Map();
const noEars = src => p => {
	const key = src + p.name + p.n;
	let keep = bald.get(key);
	if (!keep) {
		const I = p.idx;
		const P = p.pos;
		const par = Int32Array.from({ length: p.n }, (_, i) => i);
		const f = i => {
			while (par[i] !== i) i = par[i] = par[par[i]];
			return i;
		};
		const at = new Map();
		for (let i = 0; i < p.n; i++) {
			const k =
				Math.round(P[i * 3] * 1e4) +
				',' +
				Math.round(P[i * 3 + 1] * 1e4) +
				',' +
				Math.round(P[i * 3 + 2] * 1e4);
			if (at.has(k)) par[f(i)] = f(at.get(k));
			else at.set(k, i);
		}
		for (let i = 0; i < I.length; i += 3) {
			par[f(I[i])] = f(I[i + 1]);
			par[f(I[i + 1])] = f(I[i + 2]);
		}
		const hi = new Float32Array(p.n).fill(-9);
		for (const v of I) {
			const r = f(v);
			hi[r] = Math.max(hi[r], P[v * 3 + 1]);
		}
		const top = Math.max(...hi);
		keep = [];
		for (let i = 0; i < I.length; i += 3) if (hi[f(I[i])] < top - 0.01) keep.push(I[i], I[i + 1], I[i + 2]);
		bald.set(key, keep);
	}
	p.idx = keep.slice();
};
// Hair: longer, shorter, fuller or flatter, worked on the strands themselves
const hairEdit = o => (p, J) => {
	const h = J[H('C_Head')];
	const cy = h[1] + 0.09;
	const P = p.pos;
	for (let i = 0; i < p.n; i++) {
		let x = P[i * 3];
		let y = P[i * 3 + 1];
		let z = P[i * 3 + 2];
		const v = 1 + (o.vol || 0) * 0.16;
		x *= v;
		z = h[2] + (z - h[2]) * v;
		if (y > cy) y = cy + (y - cy) * (1 + (o.vol || 0) * 0.1);
		else {
			const d = cy - y;
			y = cy - d * (1 + (o.len || 0) * (d > 0.06 ? 0.45 : (0.45 * d) / 0.06));
		}
		P[i * 3] = x;
		P[i * 3 + 1] = y;
		P[i * 3 + 2] = z;
	}
};

const noRibbons = (p, J) => {
	const hd = J[H('C_Head')];
	const k = hd[1] / 1.411;
	const P = p.pos;
	const I = p.idx;
	const up = Int32Array.from({ length: P.length / 3 }, (_, i) => i);
	const at = a => {
		while (up[a] !== a) a = up[a] = up[up[a]];
		return a;
	};
	const M = new Map();
	const B = new Map();
	for (let i = 0; i < up.length; i++) {
		const key = [0, 1, 2].map(c => Math.round(P[i * 3 + c] * 5e4)).join();
		if (M.has(key)) up[at(i)] = at(M.get(key));
		else M.set(key, i);
	}
	for (let t = 0; t < I.length; t += 3) {
		up[at(I[t])] = at(I[t + 1]);
		up[at(I[t + 1])] = at(I[t + 2]);
	}
	for (const v of I) {
		const g = at(v);
		const q = B.get(g) || [9, -9, -9];
		q[0] = Math.min(q[0], P[v * 3]);
		q[1] = Math.max(q[1], P[v * 3]);
		q[2] = Math.max(q[2], P[v * 3 + 1] - hd[1]);
		B.set(g, q);
	}
	const keep = [];
	for (let t = 0; t < I.length; t += 3) {
		const [lo, hi, top] = B.get(at(I[t]));
		if (!(lo > 0.038 * k && hi > 0.085 * k && top > 0.215 * k)) keep.push(I[t], I[t + 1], I[t + 2]);
	}
	p.idx =
		I instanceof Uint32Array
			? new Uint32Array(keep)
			: I instanceof Uint16Array
				? new Uint16Array(keep)
				: keep;
};
BUILD.hair = (c, J) => {
	const src = of('hair').styles[c.s][1];
	const t = tone(c.c[0]);
	const o = c.o;
	if (src === 'g') {
		const r = mane({
			extra: [{ s: 'sidetail', o: { len: o.len, vol: o.vol } }],
			c: [c.c[0], c.c[1], c.c[2], c.c[3] || c.c[1], c.c[0], c.c[0]],
			tips: o.tips,
			inner: o.inner,
			two: o.two,
			c2: c.c[4] || c.c[1],
			at2: o.at2,
			streaks: +o.streaks || 1,
			streak: o.streak,
			at: o.at,
		});
		const full = BUILD.hair.full(c, J, src, t, o);
		full.parts[0].edit = (e => (p, J) => {
			noRibbons(p, J);
			e?.(p, J);
		})(full.parts[0].edit);
		return { ...full, ...r, parts: full.parts, look: { ...full.look, ...r.look } };
	}
	return BUILD.hair.full(c, J, src, t, o);
};
BUILD.hair.full = (c, J, src, t, o) => {
	if (src === 'back')
		return {
			parts: [{ from: null, pick: /HairBack/, key: 'hair' }],
			look: { hair: { dye: [...t, c.c[1], c.c[2]], design: DESIGN.hair(J), key: 'hair', dec: [0, 9, 0, 0] } },
		};
	return {
		parts: [
			{
				from: src,
				pick: /HAIR/,
				not: src === 'hair' ? /HAIR_02/ : /^[fg]$/.test(src) ? /HAIR_03/ : undefined,
				key: 'hair',
				edit:
					src === 'hair' || o.len || o.vol
						? (p, J) => {
								if (src === 'hair') noEars(src)(p);
								if (o.len || o.vol) hairEdit(o)(p, J);
							}
						: undefined,
			},
		],
		look: {
			hair: {
				dye: [...t, c.c[1], c.c[2]],
				design: DESIGN.hair(J),
				key: 'hair',
				dec: [o.tips, o.at * 0.07, o.streak ? 1 : 0, 0],
			},
		},
	};
};
// The undersuit always reads as clothing: a colour too close to the skin is moved away from it
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const suitOf = C => {
	const fur = C.coat?.s && C.coat.s !== 'none' ? C.coat.c : [];
	const b = [C.skin.c[0], ...fur].map(rgb);
	const a = rgb(C.suit);
	const near = b.find(q => Math.hypot(a[0] - q[0], a[1] - q[1], a[2] - q[2]) < 92);
	return near ? (near[0] + near[1] + near[2] > 330 ? '#2f3340' : '#c9ccd6') : C.suit;
};
export const bodyLook = C => ({
	skin: toned(C.skin.c[0], C.skinlook?.under),
	makeup: (C.makeup || []).filter(
		o => o.k !== 'nails' || (!/^(gloves|long)$/.test(C.gloves?.s) && !/^(long|claws)$/.test(C.handwear?.s)),
	),
	bodymarks: C.bodymarks || [],
	skinlook: C.skinlook || {},
	lash: C.lash,
	lashes: C.lashes,
	brow: C.brows ? C.brow : 'none',
	suit: suitOf(C),
	under: C.under,
	blank: C.blank ? 1 : 0,
	un: unmade(C),
	sclera: C.sclera,
	glow: C.eyes.glow,
	fangs: C.fangs === 'none' ? null : C.fangs,
	marks: C.marks,
	lips: C.lips.on ? { c: C.lips.c, a: 0.8 } : null,
	paint: C.paint,
	hide: C.hide,
});
// What each build starts from. The sliders add to this, so zero always means a balanced figure
export const FRAME = {
	base: { head: -0.12, legs: 0.12, flat: 0.3 },
	basem: {
		height: 0.35,
		shoulders: 1,
		chest: 0.1,
		masc: 1,
		waist: 0.1,
		hips: -0.8,
		head: -0.46,
		legs: 0.36,
		torso: 0.08,
		neck: 1,
		biceps: 0.68,
		forearms: 0.7,
		hands: 0.4,
		thighs: 0.1,
		calves: 0.75,
		feet: 0.2,
	},
};
// The Petit type is the same figure in chibi proportions: a big head on a small, slim body
FRAME.petit = {
	head: 5.7,
	legs: -1,
	torso: -0.8,
	arms: -0.5,
	shoulders: -0.3,
	neck: -0.8,
	hands: 0.5,
	feet: 0.7,
	flat: 0.5,
};
export const FACEBASE = { petit: { eyeSize: 0.5, nose: -1, chin: -0.8, eyeHigh: -0.6, mouthHigh: 0.6 } };
const laid = (own, base = {}) => {
	const r = { ...own };
	for (const k in base) r[k] = (r[k] || 0) + base[k];
	if (own.R) {
		r.R = { ...own.R };
		for (const k in r.R) r.R[k] += base[k] || 0;
	}
	return r;
};
export const SMALL = 0.62; // how tall a Petit character stands next to an Action one
// The neck goes on beyond 1
const FAR = ['neck'];
const near = v => Math.min(1, v || 0);
export const framed = C => {
	const r = { ...C.shape };
	const f = C.kind === 'petit' ? FRAME.petit : FRAME[C.body];
	for (const k of FAR)
		if (r[k] > 1) {
			if (C.kind !== 'petit') r[k + 'X'] = +(r[k] - 1).toFixed(3);
			r[k] = 1;
		}
	for (const k in f) r[k] = (r[k] || 0) + f[k];
	if (C.shape.R) {
		r.R = { ...C.shape.R };
		for (const k in r.R) r.R[k] += f[k] || 0;
	}
	return r;
};
export const slider = (C, k) =>
	(FAR.includes(k) ? near(C.shape[k]) : C.shape[k] || 0) +
	((C.kind === 'petit' ? FRAME.petit : FRAME[C.body])[k] || 0); // one figure slider with its starting value
export const tallness = c => (1 + (framed(c).height || 0) * 0.15) * (c.kind === 'petit' ? SMALL : 1);

const PAINTED = new Set([
	'pat',
	'ps',
	'fade',
	'fold',
	'seams',
	'detail',
	'stitchc',
	'stud',
	'trimk',
	'trimw',
	'wear',
	'split',
	'g',
	'w',
	'gs',
	'gz',
	'gy',
	'see',
]);
const CUT = ['top', 'outer', 'legs'];
const lean = (id, q, keep) =>
	!CUT.includes(id) || !q
		? q
		: {
				s: q.s,
				o: Object.fromEntries(
					Object.entries(q.o || {}).filter(
						([k]) => !PAINTED.has(k) && (keep || k !== 'mat' || q.o.mat === 'sheer'),
					),
				),
			};
const shape = C =>
	JSON.stringify({
		...C,
		panels: C.panels?.map(({ c, ...q }) => q) /* their colours are paint */,
		placed: undefined,
		strips: undefined,
		shapes: undefined,
		parts: undefined,
		hands: undefined,
		fx:
			C.fx &&
			Object.entries(C.fx)
				.map(([k, v]) => k + fxShape(v))
				.sort(),
		...Object.fromEntries(CUT.map(id => [id, lean(id, C[id], 1)])),
	});
// Patterns, prints, folds and stitching go straight to the clothes that are there
export async function relook(hero, C) {
	if (!hero?.made || !hero.relook || shape(hero.made) !== shape(C)) return false;
	{
		const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
		const moved = !same(hero.made.placed, C.placed);
		const lines = !same(hero.made.strips, C.strips);
		const solids = !same(hero.made.shapes, C.shapes) || !same(hero.made.parts, C.parts);
		const parts = !same(hero.made.parts, C.parts);
		hero.ownParts = C.parts || [];
		if (moved) wearPlaced(hero, C.placed);
		if (lines || (parts && C.strips?.some(q => q.r?.k === 'own'))) wearStrips(hero, C.strips);
		if (solids) wearShapes(hero, C.shapes, undefined, C.parts || []);
		if (
			(moved || lines || solids) &&
			!hero.tinted &&
			same(
				{ ...hero.made, placed: 0, strips: 0, shapes: 0, parts: 0 },
				{ ...C, placed: 0, strips: 0, shapes: 0, parts: 0 },
			)
		) {
			hero.made = C;
			return true;
		}
	}
	/* only what was placed by hand changed */ const cfg = await toHero(structuredClone(C));
	if (!hero.relook(cfg)) return false;
	if ((await repaint(hero, C)) === false) return false;
	hero.made = C;
	hero.tinted = 0;
	return true;
}
// Living materials (C.fx, see z/magic.js)
const still = () => {
	try {
		return matchMedia('(prefers-reduced-motion: reduce)').matches;
	} catch {
		return false;
	}
};
const dyes = async cfg => {
	const r = {};
	const b = cfg.look.body;
	for (const k in cfg.look)
		if (cfg.look[k]?.dye) {
			r[k] = [...cfg.look[k].dye];
			if (cfg.look[k].stitchC) r[k][11] = cfg.look[k].stitchC;
		}
	r.skin = [b.skin, b.skin, null, b.sock?.[0], b.sock?.[1]];
	/* the undersuit always stays plain cloth */ r.fur = (await coatOf(cfg))?.dye || Array(6).fill(b.skin);
	if (cfg.headform?.c) r.headform = cfg.headform.c;
	if (cfg.paws?.c) r.limbs = cfg.paws.c;
	return r;
};
const reach = async (C, key, A) => {
	const [id, i] = key.split('.');
	const D = structuredClone(C);
	const now = parseInt(entry(D, id).c[i].slice(1), 16);
	delete D.fx;
	entry(D, id).c[i] = '#' + (now ^ 0xffffff).toString(16).padStart(6, '0');
	const B = await dyes(await plain(D));
	const r = {};
	for (const k in A) {
		const on = A[k].flatMap((c, n) => (c && B[k]?.[n] && c !== B[k][n] ? [n] : []));
		if (on.length) r[k] = on;
	}
	return r;
};
async function living(C, cfg) {
	const bare = JSON.stringify(C, (k, v) => (k === 'c' || k === 'fx' || k === 'name' ? undefined : v));
	const A = await dyes(cfg);
	const out = {};
	for (const key in C.fx) {
		const [id, i] = key.split('.');
		if (!entry(C, id)?.c?.[i] || (entry(C, id).s === 'none' && id !== 'hair')) continue;
		const [k, c, p, r] = C.fx[key];
		const on = await once('fx' + key + bare, () => reach(C, key, A));
		for (const m in on) {
			const L = (out[m] ||= []);
			const same = L.find(
				q => q.k === k && q.c.join() === c.join() && JSON.stringify([q.p, q.r]) === JSON.stringify([p, r]),
			);
			if (same) same.on = [...new Set([...same.on, ...on[m]])];
			else L.push({ k, c, p, r, ...p, on: on[m], still: still() });
		}
	}
	return Object.keys(out).length ? out : null;
}
// Builds ahead what a tap on material k for the colour `key` would need
export async function prepare(hero, C, key, c) {
	const D = structuredClone(C);
	(D.fx ||= {})[key] = [...c];
	const cfg = await plain(D);
	const F = await living(D, cfg);
	return F ? hero.prepare(F) : 0;
}
export async function toHero(C) {
	const cfg = await plain(C);
	if (C.fx) {
		const x = await living(C, cfg);
		if (x) cfg.fx = x;
	}
	return cfg;
}
async function plain(C) {
	const B = await source(C.body);
	const J = B.J;
	const critter = C.headform.s === 'critter';
	const cfg = {
		body: C.body,
		kind: C.kind,
		shape: framed(C),
		face: { ...laid(C.face, critter ? {} : FACEBASE[C.kind]), feat: C.feat },
		parts: [],
		gear: [],
		look: {},
		iris: irisOf(C.eyes),
		flow: C.flow,
		light: C.light,
	};
	cfg.look.body = bodyLook(C);
	cfg.hairc = C.hair.c;
	if (C.feat?.beard) cfg.look.beard = hairLook(C.hair.c);
	{
		const nl = nailOf(cfg.look.body);
		if (nl) cfg.look.nails = nailLook(nl);
	} // beards take the hair colour
	const memo = new Map();
	for (const id in BUILD) {
		const c0 = C[id];
		if (!c0 || c0.s === 'none') continue;
		const S = of(id);
		const sides = c0.R
			? [
					['left', c0],
					['right', c0.R],
				]
			: [[S?.cut && c0.o.side !== 'both' ? c0.o.side : '', c0]];
		for (const [sd, c1] of sides) {
			const two = c0.R && sd === 'right';
			const c = c0.R ? { ...c1, R: undefined, o: { ...c1.o, side: sd } } : c1;
			const dep = { seen: new Set([id]), C, memo, own: id, lean };
			const r = BUILD[id](c, J, watch(C, dep.seen), cfg, B);
			if (!r) continue;
			for (const p of r.parts || []) cfg.parts.push({ ...p, from: p.from || C.body, dep });

			cfg.gear.push(
				...(r.gear || []).map((q, nth) => ({
					...q,
					...(sd && S?.cut
						? { make: (...a) => [].concat(q.make(...a) || []).map(p => oneSide(p, sd === 'left' ? 1 : -1)) }
						: {}),
					...(two ? { sd: 'R' } : {}),
					dep,
					nth: two ? nth + 8 : nth,
				})),
			);
			for (const k in r.look || {}) {
				const n = two && k === id ? id + 'R' : k;
				cfg.look[n] = { ...cfg.look[n], ...r.look[k] };
			}
		}
	}
	{
		const seen = new Set(KITSLOTS.map(s => s.id));
		const dep = { seen, C, memo };
		const on = Object.fromEntries(
			KITSLOTS.filter(({ id }) => C[id]?.s && C[id].s !== 'none').map(({ id }) => [
				id,
				{ s: C[id].s, c: C[id].c, o: KITREAD[id](C[id]) },
			]),
		);
		const K = kitOf(on);
		if (K) {
			const had = new Set(cfg.gear);
			Object.assign(cfg, applyKit({ ...cfg, kit: K }));
			cfg.gear = cfg.gear.map((g, nth) => (had.has(g) ? g : { ...g, dep, nth }));
		}
	}
	// panels: cloth in layers (z/panels.js)
	if (C.panels?.length) {
		const L = C.cape && C.cape.s !== 'none' ? C.panels.filter(p => !isTier(p)) : C.panels;
		const dep = { seen: new Set(['panels', 'cape']), C, memo };
		const D = panelDyes(L);
		const one = L.filter(p => !isTier(p));
		const glassOf = k => {
			const m = /^panel(?:top)?([0-9]+)$/.exec(k);
			const v = m && one[+m[1]]?.see;
			return v ? [9, 0.9 - 0.007 * v, 99] : null;
		};
		cfg.gear.push(
			...panelGear(L).map((q, nth) => ({
				...q,
				...(glassOf(q.key)
					? {
							make: (...a) =>
								[]
									.concat(q.make(...a))
									.filter(Boolean)
									.map(p => ({ ...p, glassY: 9 })),
						}
					: {}),
				dep,
				nth,
			})),
		);
		for (const k in D) {
			const g = glassOf(k);
			const design = DESIGN.wear(J, { arms: 0 });
			cfg.look[k] = {
				dye: D[k],
				fn: WEARFN,
				design: g ? design + GLASS(g) : design,
				key: 'wear-extra' + (g ? '-sheer' : ''),
				emit: 0,
				...(g ? { alpha: 'BLEND', glass: g, det: [0, 0, 8, 0] } : {}),
			};
		}
	}
	const head = [cfg.kind, cfg.headform, cfg.paws, cfg.look.body.hide];
	cfg.steps = {
		root: JSON.stringify([
			cfg.body,
			...head,
			!!cfg.headform && cfg.gear.some(q => q.press),
			cfg.parts.map(p => [p.from, String(p.pick), String(p.not), p.key, depText(p.dep)]),
		]),
		extra: JSON.stringify([
			...head,
			cfg.face.feat,
			cfg.look.body,
			cfg.gear.map(q => [q.key, q.press || q.surface || q.replaces ? depText(q.dep) : 0]),
		]),
	};
	return cfg;
}
// Colour-only changes skip the rebuild: the new colours go straight to the materials
export async function repaint(hero, C) {
	const cfg = await toHero(C);
	const col = new THREE.Color();
	{
		const un = q => JSON.stringify(q?.look?.body?.un || 0);
		if (un(hero.cfg) !== un(cfg)) return false;
	}
	if (hero.remagic && !hero.remagic(cfg)) return false;
	if (hero.recoat && hero.meshes.some(m => m.userData.fur) && !(await hero.recoat(cfg))) return false;
	for (const m of hero.meshes) {
		const u = m.material.userData.u;
		if (!u) continue;
		const k = m.userData.key;
		const st = cfg.look[m.userData.o?.lk || k];
		if (k === 'body' || !k) {
			const b = cfg.look.body;
			const n = m.name;
			if (/_SKIN/.test(n)) {
				if (m.userData.fur) continue;
				u.uC.value[0].set(b.skin);
				u.uC.value[1].set(b.skin);
				u.uC.value[2].set(b.suit);
				const sh = skinShade(b.skin);
				u.uTintA?.value.copy(sh.shade);
				u.uBleed?.value.copy(sh.bleed);
				if (u.uSkinO) u.uSkinO.value.y = sh.warm ? 0 : 1;
				if (b.sock) {
					u.uC.value[3].set(b.sock[0]);
					u.uC.value[4].set(b.sock[1]);
					if (b.sockP) u.uStitch?.value.set(b.sockP.c);
				}
			} else if (/Iris/.test(n)) {
				if (!b.un?.eyes) m.material.map = cfg.iris;
				u.uEmit.value = b.glow || 0;
			} else if (/EyeWhite/.test(n)) m.material.color.set(b.sclera);
			else if (/Brow/.test(n)) {
				if (b.brow !== 'none') m.material.color.set(b.brow);
			} else if (/Eyelash|Eyeline/.test(n)) m.material.color.set(b.lash);
			continue;
		}
		if (!st?.dye) continue;
		if (st.stitchC) u.uStitch?.value.set(st.stitchC);
		/* the skin under a net */ const d = [...st.dye];
		while (d.length < 6) d.push(d[d.length - 1]);
		d.forEach((c, i) => u.uC.value[i].copy(col.set(c)));
		if (st.dec) u.uDec.value.set(...st.dec);
		if (st.decal) u.tDecal.value = st.decal;
	}
	const drawn = q => {
		const b = q?.look?.body;
		const ft = q?.face?.feat;
		return JSON.stringify([
			b?.makeup,
			b?.bodymarks,
			b?.skinlook,
			b?.marks,
			b?.lips || b?.lipLook || null,
			ft && Object.values(ft).some(Boolean) ? [b?.skin, q.hairc?.[0]] : 0,
		]);
	};
	const stale = hero.marked || drawn(hero.cfg) !== drawn(cfg);
	hero.cfg = cfg;
	wear(hero);
	if (stale) hero.remark?.(cfg.look.body);
	hero.marked = 0;
} // face lines, lips and stubble follow the skin and hair colours
