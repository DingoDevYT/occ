// One character, ready to draw and move
import { legCode } from './legpat.js';
import { unroll } from './ink.js';
import * as THREE from 'three';
import { assemble, tuck, geometry, source, kindOf, H, lerp, smooth } from './avatar.js';
import { G, material, nearest, REGIONS, headU, IRIS, skinShade, furShade } from './shade.js';
import { fxOn, fxKey, fxUniforms } from './magic.js';
import { breathe } from './memo.js';
import { early } from './warm.js';
import { PAINT } from './hair.js';
import { Springs, bake } from './motion.js';
import { measured } from './keys.js';
import { keepOut } from './hull.js';
import { formOf, headGear, headE, hideEars, earsOn, lines } from './heads.js';
import { plainGear, hides, PLAIN, BARE, EARLESS } from './plain.js';
import { mouthGear } from './mouths.js';
import { seatGear, pressOn } from './fit.js';
import { eyeGear } from './eyes.js';
import { Face, addSides, trackAt } from './expressions.js';
import { edgesOf } from './detail.js';
import { limbGear } from './limbs.js';
import * as FEAT from './features.js';
import { wear } from './canvas.js';
import { makeupPaint, finish, refinish, nailGear, MARKFN, SKINFIN, FACEFIN } from './makeup.js';
import { featGear, featLook, chosen, fineLines, oldFace } from './features.js';
import { frame, markings, FACEDEC, iris, moodCell, hatFit } from './face.js';
const dot = (r, g, b, a) => {
	const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
	t.needsUpdate = true;
	return t;
};
const BLANKT = dot(255, 255, 255, 255);
const CLEAR = dot(0, 0, 0, 0);
const rgb = h => new THREE.Color(h).convertLinearToSRGB().toArray();
let greyEyes = null;
const BLANKLOOK = { lash: '#a59f98', suit: '#c9c2b8' };
const LEATHER = {
	shoes: 0.52,
	belt: 0.46,
	belts: 0.46,
	harness: 0.44,
	straps: 0.44,
	legstraps: 0.44,
	gloves: 0.36,
	neck: 0,
	bag: 0.4,
	holster: 0.46,
}; // things that are usually leather get its sheen unless their look says otherwise
const kept = new Map();

const moves = new Map();
const moveFor = (av, n, o) => {
	const J = av.J;
	const top = av.bones[H('C_Hips')]?.parent?.name || '';
	const k = JSON.stringify([
		n,
		o,
		av.B?.name,
		av.kind,
		measured(av),
		av.E?.world,
		top,
		J[top],
		Object.keys(J)
			.filter(i => /^J_(Bip|Adj)_/.test(i))
			.map(i => J[i]),
	]);
	let c = moves.get(k);
	if (c) moves.delete(k);
	else {
		c = bake(av, n, o);
		c.catch?.(() => moves.delete(k));
	}
	moves.set(k, c);
	if (moves.size > 48) moves.delete(moves.keys().next().value);
	return c;
};

const edged = new WeakMap();
const sameList = (a, b) => {
	if (a === b) return true;
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
};
const edgesFor = (ps, big) => {
	const k = ps[0].asKept;
	if (!k || ps.some(p => !p.asKept)) return edgesOf(ps, big);
	const h = edged.get(k);
	if (
		h &&
		h.big === big &&
		h.ps.length === ps.length &&
		ps.every((p, i) => h.ps[i].kept === p.asKept && h.ps[i].uv === p.uv && sameList(h.ps[i].idx, p.idx))
	)
		return h.out.slice();
	const out = edgesOf(ps, big);
	edged.set(k, { big, out: out.slice(), ps: ps.map(p => ({ kept: p.asKept, uv: p.uv, idx: p.idx })) });
	return out;
};
export class Hero {
	static async make(cfg) {
		const h = new Hero();
		await h.build(cfg);
		wear(h);
		return h;
	}
	async build(cfg) {
		cfg = featLook(cfg);
		if (cfg.headform && cfg.look?.body?.hide)
			cfg = { ...cfg, headform: { ...cfg.headform, o: { ...cfg.headform.o, hide: cfg.look.body.hide } } };
		const form = (this.form = formOf(cfg));
		const extra = form
			? [headGear(cfg)]
			: (cfg.gear || []).some(q => q.key === 'ears')
				? [
						{
							key: 'noears',
							make: (J, B, list) => {
								hideEars(list, headE(B));
								return [];
							},
						},
					]
				: [];
		if (
			form &&
			((cfg.parts || []).some(p => p.key === 'hair' && !/HairBack/.test(p.pick?.source || '')) ||
				(cfg.gear || []).some(q => q.press))
		)
			cfg = { ...cfg, headform: { ...cfg.headform, o: { ...cfg.headform.o, crown: 0 } } };
		if (form?.wide) cfg = { ...cfg, shape: { ...cfg.shape, headWide: form.wide } };
		if (form) extra[0] = headGear(cfg);
		const paws = limbGear(cfg);
		if (paws) extra.push(paws);
		else {
			const nl = nailGear(cfg);
			if (nl) extra.push(nl);
		}
		const off = cfg.look?.body?.hide;
		if (!form && chosen(cfg.face?.feat)) extra.unshift(featGear(cfg));
		if (hides(off)) extra.unshift(plainGear(off));
		const lids = !off?.eyes && !cfg.look?.body?.un?.eyes && eyeGear(cfg.look?.body || {}, frame);
		if (lids) extra.unshift(lids);
		const lipsAt = !off?.mouth && mouthGear(cfg.look?.body || {});
		if (lipsAt) extra.unshift(lipsAt);
		if (form) extra.unshift(oldFace);
		if (off?.ears && !form)
			extra.push({
				key: 'noears',
				make: (J, B, list) => {
					hideEars(list, headE(B));
					return [];
				},
			});
		this.earless = !!(form || off?.ears || (cfg.gear || []).some(q => q.key === 'ears'));
		this.bare =
			hides(off) ||
			!!cfg.look?.body?.blank ||
			!(cfg.parts || []).some(p => p.key === 'hair' && !/HairBack/.test(p.pick?.source || ''));
		extra.push(seatGear(cfg));
		this.cfg = cfg = extra.length
			? {
					...cfg,
					gear: [
						...extra,
						...(cfg.gear || []).map(q => (q.key === 'ears' ? { ...q, make: earsOn(cfg, q.make) } : q)),
					],
				}
			: cfg;
		const coat = (this.coat = await coatOf(cfg));
		fineLines(await source(cfg.body));
		try {
			early(this.plan(cfg, await source(cfg.body)));
		} catch (e) {
			console.warn('early shaders', e);
		}
		const av = (this.av = await assemble(cfg));
		const head = (this.headU = Object.assign(headU(), { uLook: { value: cfg.light === 'game' ? 1 : 0 } }));
		const gear = cfg.gear || [];
		const dy = { ...(cfg.look?.body?.blank ? BLANKLOOK : null), ...(cfg.look?.body || {}) };
		av.kind = cfg.kind === 'petit' ? 'petit' : 'normal';
		if (dy.un?.lashes) dy.lash = BLANKLOOK.lash;
		head.uEye.value.set(...av.E.eye);
		this.group = new THREE.Group();
		this.root = new THREE.Group();
		this.group.add(this.root);
		this.root.add(av.root);
		this.meshes = [];
		this.face = [];
		this.peek = [];
		this.own = [];

		if (form) {
			const E = headE(av.B);
			const hi = E.chin + 0.006;
			const lo = av.B.J[H('C_Neck')][1] - 0.004;
			for (const p of av.list)
				if (p.key === 'headfur')
					for (let i = 0; i < p.n; i++) {
						const a = i * 3;
						const y = p.rest[a + 1];
						const k = smooth(hi, lo, y) * 0.62;
						if (!k) continue;
						const v = av.W([p.rest[a], y, p.rest[a + 2]], '');
						for (let c = 0; c < 3; c++) p.pos[a + c] += (v[c] - p.pos[a + c]) * k;
					}
		}
		const hide = p => {
			p.idx = [];
		};
		const hat = gear.filter(q => q.press);
		const F = frame(av.B);
		const fit = hat.length ? hatFit(av.list, F) : [1, 1];
		if (gear.some(q => q.replaces))
			for (const p of av.list) {
				if (
					(p.kind === 'hair' && !gear.some(q => q.replaces === 'face')) ||
					(p.key === 'body' && p.kind !== 'skin')
				)
					hide(p);
				else if (p.key === 'body') {
					const y = av.B.J[H('C_Neck')][1] + 0.012;
					const R = p.rest;
					const o = [];
					for (let i = 0; i < p.idx.length; i += 3)
						if (![0, 1, 2].some(e => R[p.idx[i + e] * 3 + 1] > y && Math.abs(R[p.idx[i + e] * 3]) < 0.12))
							o.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
					p.idx = o;
				}
			}
		for (const p of av.list)
			if (p.kind === 'hair' && p.idx.length)
				for (const q of hat) {
					const n = p.n;
					const R = p.rest.slice();
					pressOn(av.list, R, n, F, q.press, fit);
					for (let i = 0; i < n; i++) {
						const a = i * 3;
						if (R[a] !== p.rest[a] || R[a + 1] !== p.rest[a + 1] || R[a + 2] !== p.rest[a + 2])
							p.pos.set(av.W([R[a], R[a + 1], R[a + 2]], 'hair'), a);
					}
				}
		for (const {
			press: { y0, r },
		} of hat)
			if (r.y < 0.19)
				for (const p of av.list)
					if (p.key === 'body' && /_SKIN/.test(p.name)) {
						const R = p.rest;
						const o = [];
						const under = i => {
							const x = R[i * 3];
							const y = (R[i * 3 + 1] - F.c[1]) / fit[1];
							const z = R[i * 3 + 2] - F.c[2] + 0.006;
							return y > y0(Math.atan2(x / r.x, z / r.z)) + 0.01;
						};
						for (let i = 0; i < p.idx.length; i += 3)
							if (under(p.idx[i]) + under(p.idx[i + 1]) + under(p.idx[i + 2]) < 2)
								o.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
						p.idx = o;
					} // the scalp a closed hat hides
		if (gear.some(q => q.key === 'shoes') || cfg.parts.some(q => q.key === 'shoes'))
			av.list.foot = av.J[H('L_Foot')][1] + 0.004;
		const worn = av.list.filter(p => p.space !== 'head');
		worn.foot = av.list.foot;
		const skull = av.B.J[H('C_Neck')][1] + 0.03;
		const heads = av.list
			.filter(p => p.key === 'body' && /_SKIN/.test(p.name))
			.map(p => {
				const o = [];
				for (let i = 0; i < p.idx.length; i += 3)
					if (
						[0, 1, 2].every(
							e => p.rest[p.idx[i + e] * 3 + 1] > skull && Math.abs(p.rest[p.idx[i + e] * 3]) < 0.13,
						)
					)
						o.push([p.idx[i], p.idx[i + 1], p.idx[i + 2]]);
				return [p, o];
			});
		await breathe();
		tuck(worn, cfg.order || ['body', 'socks', 'legs', 'shoes', 'top', 'outer']);
		await breathe();
		for (const [p, o] of heads) {
			const has = new Set();
			for (let i = 0; i < p.idx.length; i += 3) has.add(p.idx[i] + ',' + p.idx[i + 1] + ',' + p.idx[i + 2]);
			const add = o.filter(t => !has.has(t.join()));
			if (add.length) p.idx = [...p.idx, ...add.flat()];
		} // collars and hoods never trim the head
		if (dy.un?.brows || dy.brow === 'none')
			for (const p of av.list) if (p.key === 'body' && /Brow/.test(p.name)) hide(p);
		if (cfg.iris || dy.blank)
			for (const p of av.list) if (p.key === 'body' && /Highlight/.test(p.name)) hide(p); // our irises carry their own shine
		if (dy.un?.lashes || dy.lashes === 0 || (form?.spec && !dy.lashes))
			for (const p of av.list) if (p.key === 'body' && /Eyelash/.test(p.name)) hide(p);
		this.sides = addSides(av.list, av.B.names);
		const groups = new Map();
		for (const p of av.list) {
			if (!p.idx.length) continue;
			const k =
				p.key +
				'|' +
				p.name +
				'|' +
				(p.part?.sd || '') +
				(p.look?.key || '') +
				(p.morphs.length ? '|' + Math.random() : '');
			(groups.get(k) || groups.set(k, []).get(k)).push(p);
		}
		for (const ps of groups.values()) {
			await breathe();
			const p = ps[0];
			const nm = p.name;
			const body = p.key === 'body';
			const lk = p.key + (p.part?.sd || '');
			const st = { ...(cfg.look?.[lk] || {}), ...p.look, ...(p.part.look?.(p) || {}) };
			const o = {
				lk,
				map: p.map || BLANKT,
				kind: p.kind,
				alpha: p.alpha,
				tint: p.kind === 'flat' ? p.src.tint[nm] : null,
				...st,
			};
			if (!body && o.gloss === undefined && LEATHER[p.key]) o.gloss = LEATHER[p.key];
			if (body) this.dress(o, p, dy);
			if (p.key === 'headfur' || p.key === 'limbfur') this.furry(o, 0, dy, null, p);
			if (p.key === 'limbs') {
				const c = cfg.paws.c || [];
				o.dye = [c[0] || '#26222a', c[1] || '#5a3a40', c[2] || '#e0a040'];
				o.design = REGIONS({ gl: [0.7, 0, 0, 0] });
				o.key = 'limbs';
			}
			if (p.key === 'headform') {
				const c = cfg.headform.c || [];
				o.dye = [c[0] || '#2a262c', c[1] || '#8a3a44', c[2] || '#f4f1ea', c[3] || '#2a262c', '#e0b040'];
				o.design = REGIONS({ gl: [0.9, 0, 0, 0] });
				o.key = 'headform';
			}
			if (p.space === 'head' && p.cast !== 0) o.headwear ??= 1;
			if (p.look?.own) this.own.push(p.look.decal);
			if (p.look?.moods) this.moods = 1;
			if (o.detail?.userData?.edge) o.edge = o.detail.userData.edge;
			const g = geometry(ps);
			if (o.edge) g.setAttribute('aEdge', new THREE.BufferAttribute(edgesFor(ps, o.edge[2] || 1), 3));
			else if (o.roll) g.setAttribute('aEdge', new THREE.BufferAttribute(unroll(ps), 3));
			const m = this.mesh(g, o, nm, p.key);
			const _ = keepOut(this, m, ps);
			const flat = p.kind === 'flat';
			m.castShadow = !flat && o.shadow !== 0 && !o.glass;
			m.receiveShadow = !flat && p.kind !== 'face' && o.shadow !== 0 && o.shadow !== 'cast';
			m.renderOrder = /EyeWhite/.test(nm)
				? 1
				: /Iris/.test(nm)
					? 2
					: /Highlight/.test(nm)
						? 3
						: /Eyeline|Eyelash|Brow|Extra/.test(nm)
							? 4
							: o.glass
								? 7 +
									['socks', 'legs', 'top', 'sleeves', 'outer', 'apron', 'panel', 'paneltop', 'cape'].indexOf(
										p.key.replace(/[0-9]+$/, ''),
									) *
										0.1
								: o.alpha === 'BLEND' && !flat && p.kind !== 'hair'
									? 8
									: 0;
			if (o.glass) m.onBeforeRender = nearest;
			if ((p.kind === 'face' && body) || (p.key === 'headfur' && p.look?.snout)) (this.faces ||= []).push(m);
			if (body && /Iris/.test(nm)) this.irisM = m;
			if (/^(top|outer|legs)$/.test(p.key)) {
				const edge = e => (e ? e[2] || 1 : 0);
				const was = edge(o.edge);
				m.userData.redo = look => {
					const q = {
						map: p.map || BLANKT,
						kind: p.kind,
						alpha: p.alpha,
						tint: null,
						...look,
						...p.look,
						...(p.part.look?.(p) || {}),
					};
					if (q.gloss === undefined && LEATHER[p.key]) q.gloss = LEATHER[p.key];
					if (p.space === 'head' && p.cast !== 0) q.headwear ??= 1;
					if (q.detail?.userData?.edge) q.edge = q.detail.userData.edge;
					return edge(q.edge) === was ? q : null;
				};
			}
			if (body && /Eyeline|Eyelash|Brow/.test(nm)) {
				const t = this.mesh(g, { ...o, alpha: 'BLEND', peek: 1 }, nm, p.key);
				t.material.depthFunc = THREE.GreaterDepth;
				t.material.depthWrite = false;
				t.material.opacity = 0.3;
				if (/Brow/.test(nm)) t.userData.over = +cfg.face?.feat?.pts?.brow?.over?.[0] || 0;
				t.renderOrder = 9;
				this.peek.push(t);
			}
		}
		this.ix = Object.fromEntries(
			[...av.B.names, ...this.sides].map((n, i) => [n.replace(/^.*Fcl_/, '').toLowerCase(), i]),
		);
		this.always = dy.fangs
			? {
					[{ up: 'ha_fung1_up', low: 'ha_fung1_low', both: 'ha_fung1', sharp: 'ha_fung3' }[dy.fangs] ||
					'ha_fung1_up']: 1,
				}
			: null;
		await breathe();
		this.springs = new Springs(av);
		if (hat.length) this.pin(hat, F, fit);
		this.mixer = new THREE.AnimationMixer(this.root);
		this.clips = {};
		this.w = {};
		this.want = {};
		this.still = +cfg.face?.feat?.pts?.mouth?.rest?.[0] || 0;
		for (const e of cfg.extra || []) this.root.add(e(this));
	}
	mesh(g, o, name, key) {
		if (this.cfg?.fx) this.magic(o, name, key);
		const m = new THREE.SkinnedMesh(g, material(o, this.headU));
		m.userData.o = o;
		if (o.fx && m.material.userData.u?.uW) m.userData.fxk = fxKey(fxOn(o));
		m.frustumCulled = false;
		m.name = name;
		m.userData.key = key;
		m.userData.fur = o.fur || 0;
		m.bind(this.av.skel, new THREE.Matrix4());
		if (g.morphAttributes.position) {
			m.updateMorphTargets();
			this.face.push(m);
		}
		if (key === 'body' && m.material.userData?.u?.uTopE)
			m.onBeforeRender = () => this.underEdge(m.material.userData.u);
		this.root.add(m);
		this.meshes.push(m);
		return m;
	}
	// The undersuit is always whole
	underEdge(u) {
		const t =
			this.av.kind === 'petit'
				? null
				: this.meshes.find(q => q.userData.key === 'top' && /_CLOTH$/.test(q.name));
		const E = t && this.av.list.find(p => p.key === 'top' && p.topEdge)?.topEdge;
		let on = !!E && !t.material.transparent && t.layers.mask !== 0;
		for (let q = t; on && q; q = q.parent) on = q.visible;
		if (on) u.uTopE.value.set(...E);
		else u.uTopE.value.set(9, 9, 9, 0);
	}
	// Living materials: cfg.fx says which colours of which piece carry one, see magic.js
	magic(o, name, key, F = this.cfg.fx) {
		const J = this.av.B.J;
		const s = J[H('L_UpperArm')];
		const L = o.fur ? F.fur : /_SKIN/.test(name) ? F.skin : key === 'body' ? null : F[o.lk || key];
		if (L) {
			o.fx = L;
			o.fxJ = [s[0] + 0.02, s[1], s[2], J[H('L_UpperLeg')][0]];
		}
	}

	prepare(F) {
		const L = [];
		for (const m of this.meshes) {
			if (!m.userData.o || this.peek?.includes(m)) continue;
			const o = { ...m.userData.o, fx: null };
			this.magic(o, m.name, m.userData.key, F);
			if (!o.fx || m.material.userData.u?.uKind?.value > 3) continue;
			const key = m.material.customProgramCacheKey();
			const push = /keeplocks$/.test(key) ? 2 : /keep$/.test(key) ? 1 : 0;
			L.push({ o, face: m.geometry.morphAttributes.position?.length || 0, ...(push ? { push } : {}) });
		}
		early(L);
		return L.length;
	}
	// New colours, size or speed for living materials that are there already
	remagic(cfg) {
		const todo = [];
		for (const m of this.meshes) {
			const o = { fur: m.userData.fur, lk: m.userData.o?.lk };
			if (cfg.fx) this.magic(o, m.name, m.userData.key, cfg.fx);
			const L = m.material.userData.u?.uKind?.value > 3 ? [] : fxOn(o);
			if ((L.length ? fxKey(L) : '') !== (m.userData.fxk || '')) return false;
			if (L.length) todo.push([m.material.userData.u, fxUniforms(L, o.fxJ)]);
		}
		for (const [u, n] of todo)
			for (const k of ['uW', 'uMC', 'uMP', 'uMX', 'uMY', 'uMD']) if (u[k] && n[k]) u[k].value = n[k].value;
		return true;
	}

	plan(cfg, B) {
		const g = Object.assign(Object.create(Hero.prototype), {
			cfg,
			form: this.form,
			coat: this.coat,
			earless: this.earless,
			bare: this.bare,
			own: [],
			av: { B, E: { eye: [0.03, 1.5, 0.06], mouth: [1.4, 0.08], chin: 1.38 } },
		});
		const L = cfg.look || {};
		const dy = { ...(L.body?.blank ? BLANKLOOK : null), ...(L.body || {}) };
		const out = [];
		g.draw = () => null;
		for (const p of B.prims) {
			if (!/FACE$|EYE$|_SKIN/.test(p.name)) continue;
			const kind = kindOf(p.name);
			const face = Math.ceil(p.morphs.length / 20) * 20;
			const o = { map: p.map || BLANKT, kind, alpha: p.alpha, tint: null, ...L.body };
			g.dress(o, { ...p, kind, key: 'body' }, dy);
			out.push({ o, face });
			if (/Eyeline|Eyelash|Brow|Iris|Highlight/.test(p.name))
				out.push({ o: { ...o, alpha: 'BLEND', peek: 1 }, face });
		}
		for (const k in L) {
			if (k === 'body' || (!L[k].design && k !== 'mane')) continue;
			const hair = /^(hair|mane)$/.test(k);
			const o = {
				map: BLANKT,
				kind: hair ? 'hair' : 'cloth',
				alpha: k === 'hair' ? 'MASK' : 'OPAQUE',
				design: PAINT,
				...L[k],
			};
			if (!hair) out.push({ o });
			if (/^(hair|mane|top|outer|cape|neck)$/.test(k)) out.push({ o, push: k === 'mane' ? 2 : 1 });
		}
		return out;
	}
	// New paint for tops, jackets and bottoms without cutting them again
	relook(cfg) {
		const todo = [];
		for (const m of this.meshes) {
			if (!/^(top|outer|legs)$/.test(m.userData.key)) continue;
			const o = m.userData.redo?.(cfg.look[m.userData.key]);
			if (!o) return false;
			if (cfg.fx) this.magic(o, m.name, m.userData.key, cfg.fx);
			const n = material(o, this.headU);
			const same =
				n.customProgramCacheKey() === m.material.customProgramCacheKey().replace(/keep(locks)?$/, '') &&
				n.transparent === m.material.transparent &&
				n.alphaTest === m.material.alphaTest;
			todo.push([m.material.userData.u, n.userData.u]);
			n.dispose();
			if (!same) return false;
		}
		for (const [a, b] of todo) for (const k in b) if (a[k]) a[k].value = b[k].value;
		return true;
	}
	neckR(J) {
		return (
			(this.av?.list?.find?.(p => p.key === 'top')?.round ? 0.072 : 0.061) *
			(J[H('L_UpperArm')][0] > 0.13 ? 1.16 : 1)
		);
	}
	neckline() {
		const J = this.av.B.J;
		const v = this.neckR(J);
		for (const m of this.meshes) {
			const u = m.material.userData?.u;
			if (u && u.uKind.value === 0 && u.uNose.value.x > 0.03) u.uNose.value.x = v;
		}
	}
	dress(o, p, dy) {
		// the body itself: skin, eyes, brows
		const nm = p.name;
		const J = this.av.B.J;
		o.dye = null;
		o.dyeing = false;
		if (/Iris/.test(nm)) {
			o.kind = 'iris';
			o.mapGLSL = IRIS;
			o.dec = [0, 0.5, 0.115, 0.25];
			o.map = dy.un?.eyes
				? (greyEyes ||= iris({ c: ['#8f8a86', '#a9a49f', '#bdb8b2'], pupil: 'none', style: 'blank' }))
				: this.cfg.iris || o.map;
			o.decal = o.map?.userData?.shine || CLEAR;
			o.emit = dy.glow || 0;
			if (dy.iris) {
				o.dye = dy.iris;
				o.dyeing = true;
			}
		}
		if (/EyeWhite/.test(nm)) {
			const h = headE(this.av.B).eyeH;
			o.design = ` { float y = R.y - uEye.y; c *= mix(vec3(.985, .975, .985), vec3(.68, .68, .84), smoothstep(${(h * 0.02).toFixed(5)}, ${(h * 0.74).toFixed(5)}, y) * mix(.85, .16, uLook)); }`;
			o.key = 'white';
			if (dy.sclera) o.tint = rgb(dy.sclera);
		}
		if (/Eyelash|Eyeline/.test(nm) && dy.lash) o.tint = rgb(dy.lash).map(v => v * (dy.un?.lashes ? 1.15 : 1));
		if (/Brow/.test(nm) && dy.brow && dy.brow !== 'none') o.tint = rgb(dy.brow);
		if (/_SKIN/.test(nm)) {
			o.plain = dy.hide?.nose || dy.noseLook ? 1 : 0;
			{
				const E = this.av.E;
				const N = dy.noseLook || [];
				const d = E.eye[1] - E.mouth[0];
				o.nose = [N[0] ?? 0.0056, N[1] ?? 0.013, d * (N[2] ?? 0.635), dy.hide?.nose ? 0 : (N[3] ?? 1)];
			}
			const face = p.kind === 'face';
			if (!face) o.nose[0] = this.neckR(J);
			const sk = dy.skin || '#ffe6da';
			const an = J[H('L_Foot')][1];
			const hip = J[H('L_UpperLeg')][1];
			o.skin = sk;
			o.skinO = [
				dy.sockY !== undefined ? an + (hip - an) * dy.sockY : -1,
				skinShade(sk).warm ? 0 : 1,
				dy.blank ? 1 : 0,
				dy.sock?.[2] ? 1 : 0,
			];
			o.dye = [sk, sk, dy.suit || '#3a3d4a', dy.sock?.[0] || '#ffffff', dy.sock?.[1] || '#ff4a4a'];
			if (dy.sockP) o.stitchC = dy.sockP.c;
			o.key = 'skin' + p.kind;
			Object.assign(o, finish(this, dy, face));
			o.fn = MARKFN;
			if (this.coat || this.form) this.furry(o, face, dy, J, p);
			else
				o.design =
					(face ? ` float mouthY = ${this.av.E.mouth[0].toFixed(4)};` : ' float mouthY = -9.;') +
					SKIN.replace('bl * .50 *', `bl * ${J[H('C_Head')][1] > 1.45 ? '.1600' : '.4400'} *`).replace(
						'bl * dq * .8 *',
						`bl * dq * ${J[H('C_Head')][1] > 1.45 ? '.3000' : '.7000'} *`,
					) +
					(face
						? (this.bare ? BARE : '') +
							(this.earless ? EARLESS : '') +
							(hides(dy.hide) ? PLAIN(dy.hide, this.av.E.mouth[0]) : '') +
							' c = uC[1] * toL(rt); ' +
							FACEFIN +
							MOODFX +
							FACEDEC
						: (this.bare ? BARE : '') + (this.earless ? EARLESS : '') + SUIT(J, SKINFIN(J), dy.sockP));
			if (face) {
				const k = this.draw(dy);
				o.decal = k ? k.tex : CLEAR;
				o.dec = k ? k.dec : [0, 0, 1, 1];
			} else {
				const U = dy.under || {};
				const lg = U.leg || 0;
				const nk = J[H('C_Neck')][1];
				if (U.cut === 'two') o.gap = [hip + 0.04, lerp(hip, nk, 0.565)];
				/* a bare belly between the shorts and the top */ o.dec = [
					nk - 0.085,
					lerp(J[H('L_LowerLeg')][1], hip, 0.37 + lg * (lg > 0 ? 0.15 : 0.3)),
					J[H('L_UpperArm')][0] + 0.012,
					J[H('L_UpperArm')][1] - 0.085,
				];
			}
		}
	}
	// New colours for coat, head pieces and paws without a rebuild
	async recoat(cfg) {
		const C = await coatOf(cfg);
		const b = cfg.look?.body || {};
		const set = (u, L) => L.forEach((c, i) => c && u.uC.value[i]?.set(c));
		if (!C !== !this.coat || (C && (C.key !== this.coat.key || C.glsl !== this.coat.glsl))) return false;
		for (const m of this.meshes) {
			const u = m.material.userData.u;
			const k = m.userData.key;
			if (!u) continue;
			if (m.userData.fur) {
				const D = C ? C.dye : Array(6).fill(b.skin || '#ffe6da');
				const s = furShade(D[0]);
				set(u, D);
				u.uTintA.value.copy(s.shade);
				u.uBleed.value.copy(s.bleed);
				u.uLine.value.set(cfg.headform?.c?.[3] || '#2a2228');
				[b.suit, b.sock?.[0], b.sock?.[1]].forEach((c, i) => c && u.uS.value[i].set(c));
				if (b.sockP) u.uStitch?.value.set(b.sockP.c);
			} else if (k === 'headform') set(u, cfg.headform?.c || []);
			else if (k === 'limbs') set(u, cfg.paws?.c || []);
		}
		this.coat = C;
		return true;
	}
	// Fur, scales or feathers in place of skin. The undersuit, drawn mouth and face markings go on top
	furry(o, face, dy, J, p) {
		const C = this.coat || { dye: Array(6).fill(this.cfg.look?.body?.skin || '#ffe6da'), glsl: 'c = uC[0];' };
		const B = this.av.B;
		const chin = headE(B).chin;
		o.fur = 1;
		o.skin = C.dye[0];
		o.dye = C.dye;
		o.dyeing = false;
		o.key = 'fur';
		o.fn = MARKFN + (C.fn || '');
		const L = face && this.form ? lines(this.form, B.J, headE(B), this.cfg.headform.o || {}, B) : null;
		const n5 = v => v.toFixed(5);
		let s = ` vec3 s0 = toS(c); float snout = ${p?.look?.snout ? '1.' : L?.snout ? `aa(1. - length(vec2(abs(R.x) / ${n5(L.snout.w)}, (R.y - ${n5(L.snout.y)}) / ${n5(L.snout.h)}))) * step(uEye.z - .008, R.z)` : '0.'}; float isFace = ${face ? '1.' : J ? 'step(' + (chin - 0.012).toFixed(4) + ', R.y)' : 'step(' + (chin - 0.004).toFixed(4) + ', R.y)'}; { ${C.glsl} }`;
		if (face) {
			if (!dy.hide?.mouth && !/coat|none/.test(this.form?.mouth || ''))
				s += MOUTH(L || { y: headE(B).mouth[0], b: 0, w: 0.018, z: this.av.E.eye[2] - 0.02, ny: 0 });
			s = ` float mouthY = ${n5(headE(B).mouth[0])};` + s + MOODFX;
			if (L?.eye && !dy.hide?.eyes) s += RIM(L.eye);
			s += FACEDEC;
			o.line = this.cfg.headform?.c?.[3] || '#2a2228';
		} else if (J) {
			s += SUIT(J, ' c = marksOn(c, R); ', dy.sockP)
				.replace(/^[^;]*;[^;]*;/, '')
				.replace(/uC\[2\]/g, 'uS[0]')
				.replace(/uC\[3\]/g, 'uS[1]')
				.replace(/uC\[4\]/g, 'uS[2]');
			o.suits = [dy.suit || '#3a3d4a', dy.sock?.[0] || '#ffffff', dy.sock?.[1] || '#ff4a4a'];
			if (dy.sockP) o.stitchC = dy.sockP.c;
		}
		if (!face && p?.look?.snout) {
			const k = this.draw(dy);
			o.decal = k ? k.tex : CLEAR;
			o.dec = k ? k.dec : [0, 0, 1, 1];
			s += FACEDEC;
		}
		if (C.tex) o.decal2 = C.tex;
		o.design = s;
	}
	draw(dy) {
		if (this.markT === undefined) {
			dy = featLook({ ...this.cfg, look: { ...this.cfg.look, body: dy } }).look.body;
			const low = FEAT.featPaint?.(this.cfg, dy);
			const top = makeupPaint(this, dy);
			const under =
				low && top
					? (g, E) => {
							low(g, E);
							top(g, E);
						}
					: low || top || null;
			const m = dy.marks || dy.lips ? { ...(dy.marks || {}), lips: dy.lips || dy.marks?.lips } : null;
			this.markT = markings(under ? { ...(m || {}), under } : m, this.av.E, dy.paint || dy.marks?.paint);
			if (this.markT) this.own.push(this.markT.tex);
		}
		return this.markT;
	}

	pin(hat, F, [fx, fy]) {
		const { W, J } = this.av;
		const o = W(F.c, 'hair');
		const k = (W([F.c[0], F.c[1] + 0.1, F.c[2]], 'hair')[1] - o[1]) / 0.1 || 1;
		this.springs.chains = this.springs.chains.filter(c => {
			if (!c.id.startsWith('hair:')) return true;
			const p = J[c.id];
			const r0 = p.map((v, i) => F.c[i] + (v - o[i]) / k);
			const r1 = this.av.list.seat ? this.av.list.seat.at(this.av.list).inv(r0) : r0;
			const x = (r1[0] - F.c[0]) / fx;
			const y = (r1[1] - F.c[1]) / fy;
			const z = (r1[2] - F.c[2] + 0.006) / fx;
			return !hat.some(({ press: { y0, r } }) => {
				const e = y0(Math.atan2(x / r.x, z / r.z));
				return y > e - (z > 0.035 ? 0.085 : 0.012) && (r.y < 0.19 || y < e + 0.066);
			});
		});
	}
	// New markings or face paint without rebuilding: pass the same look.body
	remark(dy) {
		this.marked = 1;
		const old = this.markT?.tex;
		this.markT = undefined;
		const k = this.draw(dy);
		for (const m of this.faces || []) {
			const u = m.material.userData.u;
			u.tDecal.value = k ? k.tex : CLEAR;
			if (k) u.uDec.value.set(...k.dec);
		}
		if (old) {
			old.dispose();
			this.own = this.own.filter(t => t !== old);
		}
		refinish(this, dy);
	}
	async clip(n, o) {
		return (this.clips[n] ||= await moveFor(this.av, n, o));
	}
	set(m) {
		this.want = m;
	} // e.g. { eye_joy: 1, mth_a: .4 }
	// A whole-face expression on top of the current face, by name from expressions.js
	express(name, amount = 1, secs) {
		(this.ex ||= new Face()).set(name, amount, secs);
	}

	faceTrack(track, t, length, loops = true) {
		const k = trackAt(track, t, length, loops);
		if (k) this.express(k[1], k[2] ?? 1, k[3]);
	}
	// where the feet are, for the soft shadow on the floor: place, size and how near the ground
	steps() {
		const T = (this.toe ||= new THREE.Vector3());
		const Q = (this.heel ||= new THREE.Vector3());
		const k = this.group.scale.x || 1;
		['L', 'R'].forEach((s, i) => {
			const f = this.av.bones[H(s + '_Foot')];
			const t = this.av.bones[H(s + '_ToeBase')] || f;
			const u = G.uFeet.value[i];
			if (!f) {
				u.w = 0;
				return;
			}
			Q.setFromMatrixPosition(f.matrixWorld);
			T.setFromMatrixPosition(t.matrixWorld);
			this.low ??= Math.min(this.av.J[H('L_ToeBase')]?.[1] ?? 0.03, 0.06);
			u.set(
				(Q.x + T.x * 2) / 3,
				(Q.z + T.z * 2) / 3,
				0.195 * k,
				Math.max(0, 1 - Math.max(0, Math.min(Q.y - 0.1 * k, T.y - this.low * k)) / (0.11 * k)),
			);
		});
	}
	frame(dt) {
		this.w.eye_close ??= 0;
		const ex = this.ex && !this.ex.idle ? this.ex : null;
		const want =
			ex && dt > 0 ? (this.shown = ex.mix(this.want, dt)) : ex ? this.shown || this.want : this.want;
		{
			const f = this.headU.uFx.value;
			f.y = ex ? ex.fx[0] : 0;
			f.z = ex ? ex.fx[1] : 0;
			f.w = ex ? ex.fx[2] : 0;
		}
		for (const k in want) this.w[k] ??= 0;
		for (const k in this.w) this.w[k] += ((want[k] || 0) - this.w[k]) * (1 - Math.exp(-dt * 22));
		for (const f of this.face) {
			for (const k in this.w)
				if (this.ix[k] !== undefined)
					f.morphTargetInfluences[this.ix[k]] =
						this.form?.spec && /^eye_(fun|sorrow|angry|natural)/.test(k) ? this.w[k] * 0.45 : this.w[k]; // animal eyes stay open and friendly at rest
			for (const k in this.always || {})
				if (this.ix[k] !== undefined) f.morphTargetInfluences[this.ix[k]] = 1;
		}
		if (this.form && !this.moods)
			this.headU.uFx.value.x = Math.min(
				1,
				Math.max(this.w.eye_joy || 0, this.w.eye_joy_l || 0, this.w.eye_joy_r || 0),
			); // the lower rim lets go when the lids push up
		{
			const v = k => this.w[k] || 0;
			const L = this.headU.uLive.value;
			const k = v => Math.min(1, Math.max(0, v));
			const z = this.headU.uGaze.value;
			const G = this.eyeUV;
			L[0].set(
				k(v('eye_close') + v('eye_close_l')),
				k(v('eye_close') + v('eye_close_r')),
				k(Math.max(v('eye_joy'), v('eye_joy_l'), v('eye_joy_r'), v('mth_joy') * 0.7)) -
					k(v('eye_surprised') + v('brw_surprised') * 0.6),
				k(v('brw_angry') + v('eye_angry')) - k(v('brw_sorrow') + v('eye_sorrow')),
			);
			L[1].set(
				k(
					v('mth_a') +
						v('mth_o') * 0.8 +
						v('mth_e') * 0.6 +
						v('mth_u') * 0.4 +
						v('mth_i') * 0.3 +
						v('mth_surprised') * 0.7,
				),
				v('mth_fun') + v('mth_up') + v('mth_joy') - v('mth_down') - v('mth_sorrow') - v('mth_angry') * 0.6,
				...(G
					? [z.x / G.k[0], z.y / G.k[1]].map(v => Math.min(0.012, Math.max(-0.012, v * 1.2 || 0)))
					: [0, 0]),
			);
		}
		if (this.moods) {
			const c = moodCell(this.w);
			if (c !== this.mood && (this.moodT = (this.moodT || 0) + dt) > 0.07) {
				this.mood = c;
				this.moodT = 0;
			}
			this.headU.uFx.value.x = this.mood || 0;
		}
		this.hold?.(this, dt);
		this.group.updateMatrixWorld(true);
		this.steps();
		this.springs.step(dt);
		this.strips?.step(dt);
		this.shapes?.step(dt, this.springs?.sheets?.list);
		this.keep?.update();
		this.gaze();
		if (this.form) this.sink();
		const M = this.av.bones[H('C_Head')].matrixWorld;
		const u = this.headU;
		M.extractBasis(u.uHR.value, u.uHU.value, u.uHF.value);
		u.uHR.value.normalize();
		u.uHU.value.normalize();
		u.uHF.value.normalize();
		{
			const Mb = this.av.bones[H('C_Chest')]?.matrixWorld;
			if (Mb) {
				this.upB ||= new THREE.Vector3();
				Mb.extractBasis(u.uBR.value, this.upB, u.uBF.value);
				u.uBR.value.normalize();
				u.uBF.value.normalize();
			}
		}
		if (this.peek.length && this.cam) {
			const f = smooth(
				0.1,
				0.5,
				this.cam.position
					.clone()
					.sub(new THREE.Vector3().setFromMatrixPosition(M))
					.normalize()
					.dot(u.uHF.value),
			);
			for (const p of this.peek) {
				p.material.opacity = (0.3 + 0.7 * (p.userData.over || 0)) * f;
				p.visible = f > 0.01;
			}
		}
	}

	sink() {
		const E = (this.balls ||= (() => {
			const w = this.av.list.find(p => /EyeWhite/.test(p.name) && p.key === 'body');
			const d = w?.morphs?.[this.ix.eye_close];
			let deep = 0;
			if (d) for (let i = 2; i < d.length; i += 3) deep = Math.min(deep, d[i]);
			return deep < -0.002
				? ['l', 'r']
						.map(s => {
							const b = this.av.bones[`J_Adj_${s.toUpperCase()}_FaceEye`];
							return b && { b, s, z: b.position.z, deep };
						})
						.filter(Boolean)
				: [];
		})());
		const T = this.face[0]?.morphTargetInfluences;
		const g = k => (T && this.ix[k] !== undefined ? T[this.ix[k]] || 0 : 0);
		for (const { b, s, z, deep } of E)
			b.position.z =
				z + deep * 1.3 * Math.min(1, g('eye_close') + g('eye_joy') + g('eye_close_' + s) + g('eye_joy_' + s));
	}

	gaze() {
		const G = (this.eyeUV ??= (() => {
			const e = Object.keys(this.av.bones).find(n => /L_FaceEye/.test(n));
			const p = this.av.list.find(q => /Iris/.test(q.name) && q.key === 'body');
			if (!e || !p) return false;
			let sx = 0;
			let sy = 0;
			let xx = 0;
			let yy = 0;
			let n = 0;
			let m = [0, 0, 0, 0, 0];
			for (let i = 0; i < p.n; i++)
				if (p.rest[i * 3] > 0) {
					m[0] += p.pos[i * 3];
					m[1] += p.pos[i * 3 + 1];
					m[2] += p.uv[i * 2];
					m[3] += p.uv[i * 2 + 1];
					m[4] += p.pos[i * 3 + 2];
					n++;
				}
			m = m.map(v => v / n);
			for (let i = 0; i < p.n; i++)
				if (p.rest[i * 3] > 0) {
					const x = p.pos[i * 3] - m[0];
					const y = p.pos[i * 3 + 1] - m[1];
					sx += x * (p.uv[i * 2] - m[2]);
					xx += x * x;
					sy += y * (p.uv[i * 2 + 1] - m[3]);
					yy += y * y;
				}
			const J = this.av.J[e];
			return {
				b: this.av.bones[e],
				k: [sx / xx, sy / yy],
				o: new THREE.Vector3(m[0] - J[0], m[1] - J[1], m[4] - J[2]),
			};
		})());
		if (!G) return;
		const v = G.o.clone().applyQuaternion(G.b.quaternion).sub(G.o);
		this.headU.uGaze.value.set(v.x * G.k[0], v.y * G.k[1]);
		if (this.irisM?.material.map !== this.irisT) {
			this.irisT = this.irisM?.material.map;
			for (const m of this.meshes)
				if (/Iris/.test(m.name))
					m.material.userData.u.tDecal.value = m.material.map?.userData?.shine || CLEAR;
		}
	}
	// Frees what belongs to this character alone
	dispose() {
		wear(this, true);
		this.mixer.stopAllAction();
		this.mixer.uncacheRoot(this.root);
		this.group.removeFromParent();
		const gs = new Set();
		for (const m of this.meshes) {
			gs.add(m.geometry);
			const k =
				m.material.customProgramCacheKey() +
				m.material.transparent +
				m.material.alphaTest +
				!!m.geometry.morphAttributes.position +
				m.receiveShadow;
			if (kept.has(k)) m.material.dispose();
			else {
				kept.set(k, m.material);
			}
		}
		for (const g of gs) g.dispose();
		for (const t of this.own) t.dispose();
		this.av.skel.dispose();
		this.meshes = [];
		this.face = [];
		this.peek = [];
		this.own = [];
	}
}
// Blush and tears that come with an expression. uFx: y blush, z tears
const MOODFX = ` if (uFx.y + uFx.z > .004) { float cy = mix(uEye.y, mouthY, .45), hx = abs(R.x) - uEye.x * 1.10, hy = R.y - cy, front = smoothstep(-.075, -.045, R.z - uEye.z); float b = 1. - smoothstep(.08, 1., length(vec2(hx / .029, hy / .0145))); b = max(b, (1. - smoothstep(.2, 1., abs(hy - .002) / .0095)) * (1. - smoothstep(.020, .046, abs(R.x))) * smoothstep(.55, 1., uFx.y) * .60) * uFx.y * front; c = mix(c, c * vec3(1.0, .54, .55) + vec3(.018, .0, .004), b * .80);
  float ln = band(fract((hx + hy * .42) * 104.) - .5, .15) * step(abs(hx), .0118) * step(abs(hy), .0050) * smoothstep(.62, .92, uFx.y) * front; c = mix(c, c * vec3(.94, .40, .42), ln * .70);
  float run = uEye.y - .0125 - R.y, tx = abs(R.x) - uEye.x * 1.02 - sin(R.y * 300. + uTime * 2.6) * .0007, wd = .0032 + .0020 * smoothstep(0., .045, run), tm = aa(wd - abs(tx)) * step(0., run) * step(run, .070 * smoothstep(0., .85, uFx.z)) * step(.02, uFx.z) * front; c = mix(c, mix(c, vec3(.66, .86, 1.), .62), tm); c = mix(c, vec3(1.), tm * .85 * max(aa(.0007 - abs(tx + wd * .55)), aa(.10 - abs(fract(run * 30. - uTime * 1.1) - .5)) * step(abs(tx), wd * .45))); }`;
// The coat module is only fetched for characters that wear one
let furMod = null;
export async function coatOf(cfg) {
	const k = cfg.coat;
	if (!k || k.s === 'none') return null;
	furMod ??= await import('./fur.js').catch(() => ({}));
	const c = k.c || [];
	const B = await source(cfg.body);
	const E = headE(B);
	const made =
		k.s === 'snout' && !furMod.COATS_FUR?.snout
			? null
			: furMod.coat?.(k, { E, J: B.J, form: formOf(cfg)?.mouth === 'coat' ? cfg.headform.s : null });
	if (made) return made;
	return {
		dye: [
			c[0] || '#8a6a4a',
			c[1] || '#f2e6d4',
			c[2] || '#2a262c',
			c[3] || c[0] || '#8a6a4a',
			'#000000',
			'#000000',
		],
		glsl: 'c = mix(uC[0], uC[1], snout);',
		key: 'plain',
	};
}

const RIM = ({ s, h, tilt }) => {
	const f = v => v.toFixed(5);
	return ` { vec2 p = vec2(abs(R.x) - uEye.x, R.y - uEye.y); p = vec2(p.x * ${f(Math.cos(tilt))} + p.y * ${f(Math.sin(tilt))}, p.y * ${f(Math.cos(tilt))} - p.x * ${f(Math.sin(tilt))}); float u = p.x / ${f(0.0205 * s)}, op = ${f(0.0134 * h)} * pow(max(0., 1. - u * u), .60), rim = .0036 * (u > 0. ? 1. - smoothstep(.9, 1.75, u) : 1. - smoothstep(.9, 1.60, -u)), yy = p.y + .0012 - (u > 1. ? (u - 1.) * .0060 : u < -1. ? (u + 1.) * .0085 : 0.); c = mix(c, uLine, aa(op + rim - abs(yy)) * mix(1., smoothstep(.82, 1.04, abs(u)), max(step(0., yy), uFx.x)) * step(uEye.z - .035, R.z) * step(-1.6, u) * step(u, 1.75)); }`;
};
// The closed mouth, its corners, and the crease up to the nose
const MOUTH = L => {
	const f = v => v.toFixed(5);
	return ` { float a = abs(R.x), front = smoothstep(${f(L.z - 0.012)}, ${f(L.z)}, R.z), t = a / ${f(L.w * 1.42)}, m = abs(R.y - (${f(L.y)} + a * a * ${f(L.b)} )) - mix(.00115, .00035, smoothstep(.55, 1., t)); float ln = aa(-m) * aa(1. - t) * front; ${L.ny ? `ln = max(ln, aa(.00075 - a) * step(${f(L.y)}, R.y) * step(R.y, ${f(L.ny)}) * front);` : ''} c = mix(c, uLine, ln); }`;
};
// Skin keeps its painted lines and takes any colour
const SKIN = ` vec3 s0 = toS(c), rt = s0 / vec3(.985, .892, .816); { float wd = smoothstep(.0, .09, rt.b - rt.r) * step(2.5, uKind) * (1. - smoothstep(.012, .022, length(vec2(R.x, R.y - mouthY)))); rt = mix(rt, vec3(.985, .930, .905), wd * .88); } rt = clamp(rt, 0., 1.06); float ear = smoothstep(.088, .096, abs(R.x)) * step(2.5, uKind); rt = mix(rt, pow(rt, vec3(1.6)), .75 * (1. - ear)); rt = mix(rt, vec3(1.), ear * .45); { float near = (1. - smoothstep(.034, .058, length(vec2(abs(R.x) - uEye.x, (R.y - uEye.y) * 1.1)))) * step(2.5, uKind); rt = mix(rt, mix(vec3(1.), mix(vec3(dot(rt, vec3(.3, .45, .25))), rt, .40), .62), near); float lip = 1. - smoothstep(.030, .048, length(vec2(R.x, (R.y - mouthY) * 1.6))); float ml = dot(rt, vec3(.3, .45, .25)); rt = mix(rt, mix(ml * mix(vec3(1.10, .95, .93), vec3(1.), smoothstep(.55, .92, ml)), rt, .35), lip); float dk = 1. - smoothstep(.10, .34, dot(uC[0], vec3(.3, .45, .25))); rt = mix(rt, rt * smoothstep(.10, .86, ml), lip * dk * .8 * step(2.5, uKind)); } { float on = step(2.5, uKind), ny = mix(uEye.y, mouthY, .56), l2 = dot(rt, vec3(.3, .45, .25)); rt = mix(rt, vec3(1.), on * (1. - smoothstep(.75, 1.1, length(vec2(R.x / .017, (R.y - ny) / .021)))) * smoothstep(.60, .80, l2)); rt = mix(rt, vec3(1.), uPlain * on * (1. - smoothstep(.7, 1.1, length(vec2(R.x / .014, (R.y - mix(uEye.y, mouthY, .60)) / .019))))); float bl = 1. - smoothstep(.15, 1., length(vec2((abs(R.x) - uEye.x * 1.18) / .023, (R.y - mix(uEye.y, mouthY, .47)) / .0135))); rt *= mix(vec3(1.), vec3(1.0, .80, .80), bl * .50 * on * (1. - uSkinO.y) * (1. - uSkinO.z)); { float dq = 1. - smoothstep(.06, .26, dot(uC[1], vec3(.3, .55, .15))); rt *= mix(vec3(1.), vec3(1.20, .93, .92), bl * dq * .8 * on * (1. - uSkinO.y) * (1. - uSkinO.z)); } } rt = mix(rt, mix(vec3(dot(rt, vec3(.25, .45, .30))), vec3(1.), .25), uSkinO.y); rt = mix(rt, vec3(1.), uSkinO.z * .60); if (uLook > .5) { float on = step(2.5, uKind); rt = mix(rt, vec3(1.), mix(.72, 1., on)); vec2 bq = vec2((abs(R.x) - uEye.x * 1.12) / .027, (R.y - uEye.y + .0265) / .0125); rt *= mix(vec3(1.), vec3(1., .800, .775), exp(-dot(bq, bq)) * .20 * on * (1. - uSkinO.y) * (1. - uSkinO.z)); }`;

const SUIT = (J, fin = '', sockP = null) => {
	const n = J[H('C_Neck')];
	const s = J[H('L_UpperArm')];
	const w = s[0] > 0.13 ? 1.16 : 1;
	const f = v => v.toFixed(4);
	return ` rt = mix(vec3(1.), rt, smoothstep(uDec.y + .005, uDec.y + .03, R.y) * (1. - smoothstep(.85, .92, s0.b / max(s0.r, .01)))); c = uC[1] * toL(rt); ${fin} ${sockP ? ' vec3 bareLeg = c;' : ''} c = mix(c, mix(uC[3], uC[4], uSkinO.w * step(.5, fract(R.y * 26.))), aa(uSkinO.x - R.y)); ${sockP ? legCode(J, sockP, { top: 'uSkinO.x', col: 'uStitch', skin: 'bareLeg', mask: 'aa(uSkinO.x - R.y)' }) : ''} c = mix(c, uC[4], band(R.y - uSkinO.x + .012, .005) * step(R.y, uSkinO.x));
 { float a = abs(R.x), low = max(0., ${f(s[1] - 0.034 * w)} - R.y), arm = ${f(s[0] - 0.007)} - max(0., R.y - ${f(s[1])}) * .30 + low * low * 14. - a, neck = (length(vec2(R.x, (R.y - ${f(n[1] + 0.03 * w)}) * 1.2200)) - uNose.x); /* under a top with an upper edge of its own the undersuit ends just below that edge, see underEdge */ float ed = 9.; if (uTopE.x < 5.) { float e = abs(atan(R.x, R.z - uTopE.w)); ed = e < 1.5708 ? mix(uTopE.x, uTopE.y, smoothstep(.75, 1.45, e)) : mix(uTopE.y, uTopE.z, smoothstep(1.75, 2.75, e)); } float su = aa(min(min(arm, neck), ed - R.y)) * aa(R.y - uDec.y) * (1. - aa(R.y - uGap.x) * aa(uGap.y - R.y)) * step(R.y, ${f(n[1] + 0.03 * w)}); c = mix(c, uC[2], su); gl *= 1. - max(su, aa(uSkinO.x - R.y)); pl = su; }`;
};
