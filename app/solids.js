// Shapes on the page: pick a solid, drag it over the figure, size and turn it with two fingers, change it with the sliders
import * as THREE from 'three';
import {
	FORMS,
	MAXSHAPES,
	solid,
	cleanShapes,
	wearShapes,
	shapesOf,
	dyes,
	partOf,
	assembled,
	cleanParts,
	MAXPARTS,
	MOSTPIECES,
} from '../z/solids.js';
import {
	Still,
	down,
	noteOf,
	twinOf,
	solidOnes,
	outermost,
	pickPlaced,
	angleOn,
	angleFor,
	paintOf,
} from '../z/placed.js';
import { headU } from '../z/shade.js';
import { icon } from './icons.js';
import { workPose } from './workpose.js';
import { makeLens } from './lens.js';
import { makeHints, faceBox } from './hints.js';

const FINISH = [
	[0, 'Plain'],
	[4, 'Shiny'],
	[5, 'Metal'],
	[6, 'Glows'],
];
const turn = v => ((((v + 180) % 360) + 360) % 360) - 180;
export function shaping(K, PN) {
	const { el, $, S, edit, commit, show, toast, view } = K;
	const stage = $('stage');
	const cvs = $('view');
	const clip = (v, a, b) => Math.min(b, Math.max(a, v));
	const root = document.documentElement;
	let sel = -1;
	let side = 1;
	let joining = false;
	let G = null;
	let still = null;
	let spot = {};
	let until = 0;
	const P = new Map();
	const L = () => S.cfg.shapes || [];
	const one = () => L()[sel];
	const put = l => {
		if (l.length) S.cfg.shapes = l;
		else delete S.cfg.shapes;
	};
	const on = () => PN.cur?.id === 'shapes' && K.free();
	const redraw = () => PN.draw(true);
	const full = () => toast('That is all ' + MAXSHAPES + ' shapes. Delete one to add another.');
	const change = o => put(L().map((q, i) => (i === sel ? cleanShapes([{ ...q, ...o }])[0] || q : q)));
	const live = () => {
		const h = K.hero();
		if (h) wearShapes(h, L(), spot, S.cfg.parts || []);
	};
	const done = () => {
		spot = {};
		show();
		commit();
	};
	const val = k => one()[k] ?? FORMS[one().f]?.[k] ?? 0;
	const parts = () => S.cfg.parts || [];
	const name = q => (q.f === 'own' ? parts()[q.i]?.n || 'Own part' : FORMS[q.f].n);
	const group = () => {
		const g = one()?.g;
		return g
			? L()
					.map((q, i) => (q.g === g ? i : -1))
					.filter(i => i >= 0)
			: one()
				? [sel]
				: [];
	};

	// what can be done with a shape
	function choose(i, s = 1, quiet) {
		joining = false;
		if (i === sel && s === side) return;
		sel = i;
		side = s;
		tools();
		if (!quiet) redraw();
	}
	const near = () => {
		if (!on() || !one()) return;
		view.gz = 0.46;
		until = performance.now() + 1500;
	};
	const face = () => {
		const n = one().n;
		const g = -Math.atan2(n[0], n[2]) * 0.85;
		if (Math.hypot(n[0], n[2]) > 30) view.gy = g + Math.round((view.yaw - g) / 6.28319) * 6.28319;
	};
	const tips = (K.tips ||= makeHints(stage));
	const free = () => faceBox(K.hero(), K.cam(), stage, THREE);
	// a new shape lands on the chest; its mirror is on, and shows as soon as the shape leaves the middle
	function add(f) {
		if (L().length >= MAXSHAPES) return full();
		const h = K.hero();
		if (!h) return;
		wearShapes(h, L());
		const s = landing(h);
		if (!s) return;
		let q = cleanShapes([{ f, ...tellOf(h, s), m: 1 }])[0];
		if (!L().length) q = cleanShapes([{ ...q, s: q.s.map(v => v * 2) }])[0] || q;
		edit(c => {
			c.shapes = [...(c.shapes || []), q];
		});
		sel = L().length - 1;
		side = 1;
		view.gy = Math.round(view.yaw / 6.28319) * 6.28319 + 0.3;
		tools();
		redraw();
		K.settled().then(() => {
			near();
			if (!one() || tips.knows('shapes')) return;
			workPose.now();
			tips.drag('shapes', () => (G ? null : ring), free);
		});
	}
	const landing = h => {
		const J = h.av.J;
		const c = J.J_Bip_C_UpperChest || J.J_Bip_C_Chest;
		const n = J.J_Bip_C_Neck || [0, c[1] + 0.14, 0];
		const low = J.J_Bip_C_Hips[1];
		const all = solidOnes(h).filter(m => !/^(hair|mane|headfur|cape)$/.test(m.userData.key));
		const used = shapesOf(h).asPlaced();
		let first = null;
		for (let y = c[1] + (n[1] - c[1]) * 0.3; y > low; y -= 0.035) {
			const s = down(h, [0, y, c[2] + 0.35], [0, 0, 1], 0.6, all);
			if (!s) continue;
			const q = noteOf(s);
			first ||= s;
			if (!used.some(v => Math.hypot(...v.p.map((x, k) => x - q.p[k])) < 300)) return s;
		}
		return first;
	};

	const tellOf = (h, s) => shapesOf(h).note(s);
	// a tap on another shape while a group is being made takes it in or out
	function join(i) {
		if (i === sel) return;
		edit(c => {
			const l = c.shapes;
			const g = l[sel].g || (Math.max(0, ...l.map(q => q.g || 0)) % 99) + 1;
			l[sel].g = g;
			if (l[i].g === g) delete l[i].g;
			else l[i].g = g;
			if (l.filter(q => q.g === g).length < 2) delete l[sel].g;
		});
		tools();
		redraw();
	}
	// the shapes of the group become one own part, and the part takes their place
	function keep() {
		const h = K.hero();
		const I = group();
		if (!h || !I.length) return;
		if (parts().length >= MAXPARTS) return toast('That is all ' + MAXPARTS + ' own parts. Delete one first.');
		if (I.some(i => L()[i].f === 'own')) return toast('A part cannot hold another part.');
		const p = partOf(h, I, 'Part ' + (parts().length + 1));
		if (!p) return;
		const W = assembled(p);
		const at0 = L()[I[0]];
		const q = {
			f: 'own',
			i: parts().length,
			p: at0.p,
			n: at0.n,
			on: at0.on,
			r: at0.r || 0,
			s: W.size.map(v => Math.round(v * 1e4)),
			c: at0.c,
			...(at0.m ? { m: 1 } : {}),
		};
		edit(c => {
			c.parts = [...(c.parts || []), p];
			c.shapes = [...c.shapes.filter((_, i) => !I.includes(i)), cleanShapes([q])[0]];
		});
		sel = L().length - 1;
		side = 1;
		joining = false;
		tools();
		redraw();
		toast(p.n + ' is saved. Add it again below, or use it as the row of a strip.');
	}
	function addPart(i) {
		if (L().length >= MAXSHAPES) return full();
		const h = K.hero();
		if (!h) return;
		const s = landing(h);
		if (!s) return;
		const W = assembled(parts()[i]);
		const q = cleanShapes([
			{ f: 'own', i, ...tellOf(h, s), s: W.size.map(v => Math.round(v * 1e4)), m: 1 },
		])[0];
		edit(c => {
			c.shapes = [...(c.shapes || []), q];
		});
		sel = L().length - 1;
		side = 1;
		tools();
		redraw();
		K.settled().then(near);
	}
	function copy() {
		if (L().length >= MAXSHAPES) return full();
		const q = structuredClone(one());
		q.p[1] -= Math.max(200, q.s[1] * 0.6);
		edit(c => {
			c.shapes = [...c.shapes, q];
		});
		sel = L().length - 1;
		side = 1;
		tools();
		redraw();
		near();
	}
	function remove() {
		const n = name(one());
		edit(() => put(L().filter((_, i) => i !== sel)));
		sel = -1;
		tools();
		redraw();
		toast(n + ' deleted. Undo brings it back.');
	}
	function top() {
		const h = K.hero();
		const u = h.shapes?.units.find(u => u.i === sel && u.side === 1);
		const t = u && outermost(h, u.s);
		if (!t || t.mesh === u.s.mesh) return toast('It already lies on top.');
		edit(() => change(h.shapes.note(t)));
		tools();
	}
	const BTN = [
		[
			'flip',
			'Mirror',
			() => {
				edit(() => change({ m: one().m ? 0 : 1 }));
				side = 1;
				tools();
				redraw();
			},
			() => !!one().m,
		],
		['copy', 'Copy', copy],
		['palette', 'Colour', () => PN.colour(), () => PN.mode === 'colour'],
		['front', 'On top', top],
		['bin', 'Delete', remove],
		['check', 'Done', () => choose(-1)],
	];

	// on the stage
	const ring = el('i', { id: 'oring' });
	const knob = el('button', { id: 'oknob', 'aria-label': 'Drag to resize and turn' });
	const box = el('div', { id: 'obtns', role: 'group', 'aria-label': 'This shape' });
	const wrap = el('div', { id: 'solid', hidden: true }, ring, knob, box);
	knob.innerHTML = icon('spin');
	tips.name(knob, 'Size and turn', free);
	stage.append(wrap);
	function tools() {
		const q = one();
		if (on()) root.classList.toggle('placing', !!q);
		if (!q) return;
		box.replaceChildren(
			...BTN.map(([k, t, fn, lit]) => {
				const b = el('button', { 'aria-label': t, onclick: fn });
				b.innerHTML = icon(k);
				b.append(el('span', { textContent: t }));
				if (lit) b.setAttribute('aria-pressed', !!lit());
				return b;
			}),
		);
		at = null;
	}
	// the figure stands in the working pose exactly as long as a shape is in hand on this page
	let posed = false;
	let kind = null;
	function pose() {
		if (kind !== S.cfg.kind) {
			const first = kind === null;
			kind = S.cfg.kind;
			if (!first && one()) {
				sel = -1;
				tools();
				if (on()) redraw();
			}
		}
		const v = on() && !!one();
		if (v !== posed) {
			posed = v;
			v ? workPose.on('shapes') : workPose.off('shapes');
		}
	}
	// how many pieces a shape lays, and a word as soon as some are left out. Written only when it changes
	const count = () => el('p', { class: 'note', id: 'opieces' });
	const many = () =>
		el('p', {
			class: 'note',
			id: 'omany',
			role: 'status',
			hidden: true,
			textContent: 'Too many pieces: make them bigger or remove some.',
		});
	function tally() {
		const a = document.getElementById('opieces');
		const b = document.getElementById('omany');
		const s = K.hero()?.shapes;
		if (b) {
			const h = !s?.missing;
			if (b.hidden !== h) b.hidden = h;
		}
		if (a) {
			const n = s ? s.units.filter(u => u.i === sel).length : 0;
			const t =
				n +
				(n === 1 ? ' piece' : ' pieces') +
				', ' +
				(s?.units.length || 0) +
				' of ' +
				MOSTPIECES +
				' on the character';
			if (a.textContent !== t) a.textContent = t;
		}
	}
	let at = null;
	let was = false;
	function handles() {
		pose();
		if (on()) tally();
		const v = on();
		const h = K.hero();
		const q = v && one() && h?.shapes?.seen(sel, K.cam(), side);
		wrap.hidden = !v;
		if (was && !v) root.classList.remove('placing', 'placing-r');
		was = v;
		ring.hidden = knob.hidden = box.hidden = !q;
		if (!q) return;
		const w = stage.clientWidth;
		const H = stage.clientHeight;
		const x = ((q.x + 1) / 2) * w;
		const y = ((1 - q.y) / 2) * H;
		const r = clip((q.r * H) / 2 + 7, 28, H * 0.42);
		const kr = (r + 13) * 0.7071;
		ring.style.cssText = `translate:${(x - r).toFixed(1)}px ${(y - r).toFixed(1)}px;width:${(r * 2).toFixed(1)}px;height:${(r * 2).toFixed(1)}px`;
		ring.classList.toggle('far', q.facing < 0);
		if (G) until = 0;
		if (performance.now() < until) K.lean((q.y + 0.14) * 0.035);
		if (G?.mode !== 'knob')
			knob.style.translate = `${clip(x + kr - 22, 4, w - 48).toFixed(1)}px ${clip(y + kr - 22, 4, H - 48).toFixed(1)}px`;
		if (G?.moved) {
			at = null;
			return;
		}
		if (at && Math.hypot(at.x - x, at.y - y) < 16 && at.w === w && at.h === H) return;
		at = { x, y, w, h: H };
		const bw = box.offsetWidth;
		const right = x - r < bw + 14;
		root.classList.toggle('placing-r', right);
		box.style.translate = `${(right ? w - bw - 8 : 8).toFixed(0)}px ${(view.box?.t || 0).toFixed(0)}px`;
	}
	const glass = makeLens(stage, cvs);
	function lens() {
		const g = G?.moved && G.mode === 'drag' && G.touch && P.get(G.id);
		const m = g && middle();
		if (m) {
			glass.at(m[0], m[1]);
			glass.draw();
		} else glass.off();
	}

	// fingers and mouse
	const ndc = (x, y) => {
		const r = cvs.getBoundingClientRect();
		return [((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2];
	};
	const pick = (x, y, px) =>
		K.hero()?.shapes
			? pickPlaced(K.hero(), K.cam(), ...ndc(x, y), (px / cvs.clientHeight) * 2, sel, K.hero().shapes)
			: null;
	const middle = () => {
		const q = K.hero()?.shapes?.seen(sel, K.cam(), side);
		const r = cvs.getBoundingClientRect();
		return (
			q && [((q.x + 1) / 2) * r.width + r.left, ((1 - q.y) / 2) * r.height + r.top, (q.r * r.height) / 2]
		);
	};
	const saw = () => {
		const h = K.hero();
		if (!still || still.hero !== h) still = new Still(h, K.cam());
		else if (still.stale) still.lay();
		return still;
	};
	const tell = o => {
		const m =
			side < 0 && o.p ? { ...o, p: [-o.p[0], o.p[1], o.p[2]], n: [-o.n[0], o.n[1], o.n[2]] } : { ...o };
		if (side < 0 && 'r' in m) m.r = -m.r;
		change(m);
	};
	const sided = () => (side < 0 ? twinOf(one()) : one());
	const turned = () => (side < 0 ? -val('r') : val('r'));
	const spotNow = () => K.hero().shapes?.units.find(u => u.i === sel && u.side === side)?.s;
	function slide(x, y) {
		const st = saw();
		const h = K.hero();
		let s = st.at(...ndc(x, y));
		if (!s) {
			const m = middle();
			if (!m) return;
			for (let i = 1; i <= 24 && !s; i++)
				s = st.at(...ndc(x + ((m[0] - x) * i) / 24, y + ((m[1] - y) * i) / 24));
			if (!s) return;
		}
		{
			const o = h.shapes.note(s);
			tell({ ...o, r: angleFor(h, s, G.a, o) });
		}
		spot = side > 0 ? { [sel]: s } : {};
		if (G.mates?.length) {
			const dx = x - G.from[0];
			const dy = y - G.from[1];
			put(
				L().map((q, i) => {
					const m = G.mates.find(m => m.i === i);
					const t = m && st.at(...ndc(m.x + dx, m.y + dy));
					if (!t) return q;
					const o = h.shapes.note(t);
					if (side < 0) {
						o.p[0] *= -1;
						o.n[0] *= -1;
					} else spot[i] = t;
					return { ...q, ...o };
				}),
			);
		}
		live();
	}
	const span = () => {
		const [a, b] = [...P.values()];
		return [Math.hypot(a[0] - b[0], a[1] - b[1]), (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI];
	};
	const scale = (k, a) => {
		const h = K.hero();
		const t = spotNow();
		if (!t) return;
		const lo = 15 / Math.min(...G.s);
		const hi = 5000 / Math.max(...G.s);
		const m = clip(k, lo, hi);
		tell({ s: G.s.map(v => Math.round(v * m)), r: angleFor(h, t, a, sided()) });
		spot = {};
		live();
	};
	function begin(mode, e, more = {}) {
		const h = K.hero();
		const t = spotNow();
		view.finger = 1;
		view.gy = view.yaw;
		view.gp = view.pitch;
		G = {
			mode,
			id: e.pointerId,
			touch: e.pointerType === 'touch',
			x: e.clientX,
			y: e.clientY,
			moved: false,
			a: t ? angleOn(h, t, turned(), sided()) : 0,
			s: [...one().s],
			was: JSON.stringify(L()),
			...more,
		};
	}
	function press(e) {
		until = 0;
		if (!on()) return false;
		P.set(e.pointerId, [e.clientX, e.clientY]);
		if (G) {
			if (G.mode === 'drag' && P.size === 2) {
				const [d, a] = span();
				const w = G;
				begin('pinch', e, { d0: d, a0: a, was: w.was, moved: w.moved });
			}
			return true;
		}
		if (P.size === 2 && one()) {
			const m = middle();
			const [a, b] = [...P.values()];
			if (m && Math.hypot((a[0] + b[0]) / 2 - m[0], (a[1] + b[1]) / 2 - m[1]) < Math.max(120, m[2] + 70)) {
				const [d, q] = span();
				begin('pinch', e, { d0: d, a0: q });
				return true;
			}
			return false;
		}
		if (P.size > 1) return false;
		const near0 = one() && middle();
		const px = e.pointerType === 'touch' ? 24 : 8;
		const hit =
			pick(e.clientX, e.clientY, px) ||
			(near0 && Math.hypot(e.clientX - near0[0], e.clientY - near0[1]) < near0[2] * 0.9 + px
				? { i: sel, side }
				: null);
		if (!hit) return false;
		choose(hit.i, hit.side);
		begin('drag', e);
		const m = middle();
		G.dx = m ? m[0] - e.clientX : 0;
		G.dy = m ? m[1] - e.clientY : 0;
		if (m && one().g) {
			const r = cvs.getBoundingClientRect();
			G.from = m;
			G.mates = group()
				.filter(i => i !== sel)
				.map(i => {
					const q = K.hero().shapes?.seen(i, K.cam(), side);
					return q && { i, x: ((q.x + 1) / 2) * r.width + r.left, y: ((1 - q.y) / 2) * r.height + r.top };
				})
				.filter(Boolean);
		}
		return true;
	}
	function move(e) {
		const p = P.get(e.pointerId);
		if (!p) return !!G;
		P.set(e.pointerId, [e.clientX, e.clientY]);
		if (!G) return false;
		if (G.mode === 'drag') {
			if (!G.moved && Math.hypot(e.clientX - G.x, e.clientY - G.y) < 6) return true;
			G.moved = true;
			const X = e.clientX + G.dx;
			const Y = e.clientY + G.dy;
			G.cx ||= 0;
			G.cy ||= 0;
			slide(X + G.cx, Y + G.cy);
			for (let n = 0; n < 2 && !G.mates?.length; n++) {
				const g = K.hero()?.shapes?.pegs;
				if (g) {
					g.was = null;
					g.update();
				}
				/* where it is now, not in the last picture */ const m = middle();
				const ex = m ? X - m[0] : 0;
				const ey = m ? Y - m[1] : 0;
				const far = Math.hypot(ex, ey);
				if (far < 1.5 || far > 60) break;
				G.cx = clip(G.cx + ex * 0.8, -40, 40);
				G.cy = clip(G.cy + ey * 0.8, -40, 40);
				slide(X + G.cx, Y + G.cy);
			}
		} else if (G.mode === 'pinch' && P.size > 1) {
			const [d, a] = span();
			if (!G.moved && Math.abs(d - G.d0) < 5 && Math.abs(turn(a - G.a0)) < 4) return true;
			G.moved = true;
			scale(d / G.d0, G.a - turn(a - G.a0));
		}
		return true;
	}
	function up(e) {
		if (G?.moved) tips.done('shapes');
		P.delete(e.pointerId);
		if (!G) return false;
		if (P.size) {
			G.mode = 'rest';
			return true;
		}
		const g = G;
		G = still = null;
		view.finger = 0;
		if (g.moved && JSON.stringify(L()) !== g.was) {
			done();
			redraw();
		}
		return true;
	}
	knob.onpointerdown = e => {
		knob.setPointerCapture(e.pointerId);
		const m = middle();
		if (!m) return;
		P.clear();
		P.set(e.pointerId, [e.clientX, e.clientY]);
		begin('knob', e, {
			m,
			d0: Math.max(12, Math.hypot(e.clientX - m[0], e.clientY - m[1])),
			a0: (Math.atan2(e.clientY - m[1], e.clientX - m[0]) * 180) / Math.PI,
		});
	};
	knob.onpointermove = e => {
		if (G?.mode !== 'knob') return;
		G.moved = true;
		const [x, y] = [e.clientX - G.m[0], e.clientY - G.m[1]];
		const r = stage.getBoundingClientRect();
		knob.style.translate = `${(e.clientX - r.left - 22).toFixed(1)}px ${(e.clientY - r.top - 22).toFixed(1)}px`;
		scale(Math.max(8, Math.hypot(x, y)) / G.d0, G.a - turn((Math.atan2(y, x) * 180) / Math.PI - G.a0));
	};
	knob.onpointerup = knob.onpointercancel = up;
	let wheeling = 0;
	function wheel(e) {
		if (!on() || !one()) return false;
		const m = middle();
		if (!m || Math.hypot(e.clientX - m[0], e.clientY - m[1]) > m[2] + 70) return false;
		const k = Math.exp(-e.deltaY * 0.001);
		change({ s: one().s.map(v => Math.round(v * k)) });
		live();
		clearTimeout(wheeling);
		wheeling = setTimeout(done, 350);
		return true;
	}
	function key(e) {
		if (!on() || !one()) return false;
		if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) {
			edit(() => change({ r: turn(val('r') + (e.shiftKey ? 15 : -15)) }));
			return true;
		}
		if (e.code === 'Delete' || e.code === 'Backspace') {
			remove();
			return true;
		}
		if (e.code === 'Escape') {
			choose(-1);
			return true;
		}
		return false;
	}
	function tap(x, y) {
		if (on()) {
			if (one()) {
				choose(-1);
				return true;
			}
			return L().length > 0;
		}
		const hit = pick(x, y, 6);
		if (!hit || !K.free()) return false;
		sel = hit.i;
		side = hit.side;
		PN.open('gear', 'shapes');
		tools();
		return true;
	}

	// pictures of the shapes
	const pics = new Map();
	let queue = [];
	let going = false;
	let set = null;
	const scene = () => {
		if (set) return set;
		const s = new THREE.Scene();
		const c = new THREE.PerspectiveCamera(18, 1, 0.01, 10);
		const m = new THREE.Mesh(new THREE.BufferGeometry(), paintOf(headU()));
		const sun = K.lights(s);
		m.frustumCulled = false;
		s.add(m);
		return (set = { s, c, m, sun });
	};
	function draw(q) {
		const { s, c: cam, m } = scene();
		const F = q.f === 'own' ? assembled({ l: q.l }) : solid(q);
		const g = new THREE.BufferGeometry();
		const n = F.n;
		const cols = (F.cols || dyes(q)).map(h => new THREE.Color(h));
		const C = new Float32Array(n * 3);
		const U = new Float32Array(n * 2);
		const A = new Float32Array(n * 3);
		let lo = [9, 9, 9];
		let hi = [-9, -9, -9];
		for (let i = 0; i < n; i++) {
			cols[F.dye[i]].toArray(C, i * 3);
			U[i * 2] = F.reg[i];
			U[i * 2 + 1] = 0.5;
			for (let k = 0; k < 3; k++) {
				lo[k] = Math.min(lo[k], F.pos[i * 3 + k]);
				hi[k] = Math.max(hi[k], F.pos[i * 3 + k]);
			}
		}
		for (const [k, a, w] of [
			['position', F.pos, 3],
			['normal', F.nor, 3],
			['color', C, 3],
			['uv', U, 2],
			['aRest', A, 3],
		])
			g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(a), w));
		g.setIndex(F.idx);
		m.geometry.dispose();
		m.geometry = g;
		const c = lo.map((v, k) => (v + hi[k]) / 2);
		const R = Math.hypot(...hi.map((v, k) => v - lo[k])) / 2;
		cam.position.set(c[0] + R * 3.2, c[1] + R * 2.2, c[2] + R * 6.2);
		cam.lookAt(...c);
		cam.updateMatrixWorld();
		return K.snap(s, cam, 144);
	}
	const plain = q =>
		q.f === 'own'
			? { f: 'own', l: parts()[q.i]?.l || [] }
			: { f: q.f, s: q.s, t: q.t, b: q.b, o: q.o, v: q.v, k: q.k, c: q.c };
	const START = { c: ['#8f9bd0', '#5b6498'] };
	function pic(q0) {
		const q = plain(q0);
		const id = JSON.stringify(q);
		const v = el('canvas', { width: 144, height: 144, class: 'pic' });
		const lay = p => v.getContext('2d').drawImage(p, 0, 0);
		if (pics.has(id)) {
			lay(pics.get(id));
			return v;
		}
		queue.push(() => {
			if (!v.isConnected) return;
			if (!pics.has(id)) {
				if (pics.size > 120) pics.delete(pics.keys().next().value);
				pics.set(id, draw(q));
			}
			lay(pics.get(id));
		});
		if (!going) {
			going = true;
			const next = () => {
				const f = queue.shift();
				if (!f) {
					going = false;
					return;
				}
				try {
					f();
				} catch (e) {
					console.error('shape picture', e);
				}
				setTimeout(next, 12);
			};
			setTimeout(next, 30);
		}
		return v;
	}
	const first = f => cleanShapes([{ f, p: [0, 0, 0], n: [0, 0, 100], ...START }])[0];

	// the page in the panel
	function page(T) {
		if (!one()) sel = -1;
		tools();
		const q = one();
		const forms = fn =>
			el(
				'div',
				{ class: 'tiles six' },
				Object.keys(FORMS).map(f =>
					PN.tile(f, FORMS[f].n, q?.f === f, () => fn(f), pic(q ? { ...first(f), c: q.c } : first(f))),
				),
			);
		const worn = L().length
			? [
					T.h3('On the character, ' + L().length + ' of ' + MAXSHAPES),
					el(
						'div',
						{ class: 'tiles six' },
						L().map((v, i) =>
							PN.tile(
								i,
								name(v),
								joining ? (!!v.g && v.g === one()?.g) || i === sel : i === sel,
								() => {
									if (joining) return join(i);
									choose(i === sel ? -1 : i);
									if (one()) {
										face();
										near();
									}
								},
								pic(v),
							),
						),
					),
				]
			: [];
		const mine = parts().length
			? [
					T.h3('Your own parts'),
					el(
						'div',
						{ class: 'tiles six' },
						parts().map((p, i) => PN.tile('own' + i, p.n, false, () => addPart(i), pic({ f: 'own', i }))),
					),
				]
			: [];
		if (!q)
			return T.page(
				...worn,
				...(worn.length ? [many()] : []),
				T.h3('Add a shape'),
				forms(add),
				...mine,
				...(worn.length
					? []
					: [
							T.note(
								'Pick a shape. It lands on the chest, then drag it anywhere. Two fingers size and turn it.',
							),
						]),
			);
		const num = (n, get, fn, z = 0, lo = -1) =>
			T.range(
				n,
				get,
				v => {
					change(fn(v));
				},
				z,
				lo,
				live,
			);
		const size = (n, k) =>
			num(
				n,
				() => Math.sqrt((one().s[k] - 15) / 1985),
				v => ({ s: one().s.map((x, i) => (i === k ? Math.round(15 + v * v * 1985) : x)) }),
				0,
				0,
			);
		const per = (n, k, a, lo = -1) =>
			num(
				n,
				() => val(k) / a,
				v => ({ [k]: Math.round(v * a) }),
				0,
				lo,
			);
		const chip = (t, lit, fn) => {
			const b = el('button', { textContent: t, onclick: fn });
			b.setAttribute('aria-pressed', lit);
			return b;
		};
		// one shape laid round an arm, a leg or the waist: it stays one entry, however many pieces it lays
		const rz = o => change({ z: { n: 6, l: 6, g: -20, ...one().z, ...o } });
		const around = [
			T.h3('All round'),
			el('div', { class: 'ftags wrap' }, [
				chip(q.z ? 'Back to one piece' : 'Lay it all round', !!q.z, () => {
					edit(() => (q.z ? change({ z: undefined }) : rz({})));
					redraw();
				}),
				...(q.z
					? [
							chip('Rows in line', q.z.b === 0, () => {
								edit(() => rz({ b: one().z.b === 0 ? undefined : 0 }));
								redraw();
							}),
						]
					: []),
			]),
			...(q.z
				? [
						count(),
						many(),
						T.fine([
							num(
								'Pieces round',
								() => ((one().z?.n || 1) - 1) / 15,
								v => ({ z: { ...one().z, n: 1 + Math.round(v * 15) } }),
								0,
								0,
							),
							num(
								'Rows',
								() => ((one().z?.l || 1) - 1) / 11,
								v => ({ z: { ...one().z, l: 1 + Math.round(v * 11) } }),
								0,
								0,
							),
							num(
								'Overlap',
								() => -(one().z?.g ?? -20) / 50,
								v => ({ z: { ...one().z, g: Math.round(-v * 50) } }),
								0.4,
							),
						]),
					]
				: []),
		];
		const I = group();
		const together = [
			T.h3(I.length > 1 ? 'Group of ' + I.length : 'Group'),
			el('div', { class: 'ftags wrap' }, [
				...(L().length > 1
					? [
							chip(joining ? 'Done' : 'Choose what belongs to it', joining, () => {
								joining = !joining;
								redraw();
								if (joining) toast('Tap the shapes above that belong together.');
							}),
						]
					: []),
				...(I.length > 1
					? [
							chip('Take apart', false, () => {
								const g = one().g;
								edit(c => {
									for (const v of c.shapes) if (v.g === g) delete v.g;
								});
								redraw();
							}),
						]
					: []),
				...(q.f !== 'own' ? [chip('Save as own part', false, keep)] : []),
			]),
		];
		if (q.f === 'own')
			return T.page(
				...worn,
				T.h3(name(q)),
				T.fine([
					size('Wide', 0),
					size('High', 1),
					size('Deep', 2),
					per('Turn', 'r', 180),
					num(
						'Lift',
						() => val('l') / 1500,
						v => ({ l: Math.round(v * 1500) }),
					),
					per('Swings', 'w', 100, 0),
				]),
				...around,
				...mine,
				T.h3('Add a shape'),
				forms(add),
			);
		return T.page(
			...worn,
			T.h3('Its shape'),
			forms(f => {
				const F = FORMS[f];
				edit(() => change({ f, t: F.t || 0, b: F.b || 0, o: F.o || 0, v: F.v || 0 }));
				redraw();
			}),
			T.fine([
				size('Wide', 0),
				size('High', 1),
				size('Deep', 2),
				per('Taper', 't', 100),
				per('Bend', 'b', 270),
				per('Hollow', 'o', 90, 0),
				per('Round edges', 'v', 100, 0),
			]),
			T.h3('How it sits'),
			T.fine([
				per('Turn', 'r', 180),
				per('Nod', 'e', 180),
				per('Lean', 'u', 180),
				num(
					'Lift',
					() => val('l') / 1500,
					v => ({ l: Math.round(v * 1500) }),
				),
				per('Swings', 'w', 100, 0),
			]),
			...around,
			T.h3('Finish'),
			el(
				'div',
				{ class: 'ftags wrap' },
				FINISH.map(([k, n]) =>
					chip(n, (q.k || 0) === k, () => {
						edit(() => change({ k }));
						redraw();
					}),
				),
			),
			...together,
			...mine,
			T.h3('Add another'),
			el(
				'div',
				{ class: 'tiles six' },
				Object.keys(FORMS).map(f => PN.tile(f, FORMS[f].n, false, () => add(f), pic(first(f)))),
			),
		);
	}
	const dock = () =>
		one()
			? {
					cols: ['Colour', 'Inside'],
					first: () => ['#7a86a8', '#4a5470'],
					get: i => one()?.c[i] || '#ffffff',
					set: (i, h) => {
						change({ c: one().c.map((v, j) => (j === i ? h : v)) });
					},
					how: live,
				}
			: null;
	return {
		down: press,
		move,
		up,
		wheel,
		key,
		tap,
		handles,
		lens,
		page,
		dock,
		pic: i => pic({ f: 'own', i }),
		refresh() {
			spot = {};
			if (!one()) sel = -1;
			tools();
		},
		get held() {
			return !!G;
		},
		get sel() {
			return sel;
		},
		add,
		choose,
	};
}
