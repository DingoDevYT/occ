// Placing things by hand: pick an item, drag it over the figure, pinch and twist it. The items themselves are made in z/placed.js
import * as THREE from 'three';
import {
	ITEMS,
	GROUPS,
	picture,
	MAXPLACED,
	SIZE,
	LIFT,
	Still,
	wearPlaced,
	noteOf,
	twinOf,
	chest,
	outermost,
	find,
	pickPlaced,
	angleOn,
	angleFor,
	paintOf,
	word,
	inkFor,
} from '../z/placed.js';
import { headU } from '../z/shade.js';
import { icon } from './icons.js';
import { workPose } from './workpose.js';
import { read, write } from './panel.js';

export function placing(K, PN) {
	const { el, $, S, edit, commit, show, toast, view } = K;
	const stage = $('stage');
	const cvs = $('view');
	const clip = (v, [a, b]) => Math.min(b, Math.max(a, v));
	let sel = -1;
	let side = 1;
	let G = null;
	let still = null;
	let lifting = false;
	let spot = {};
	const P = new Map();
	const L = () => S.cfg.placed || [];
	const one = () => L()[sel];
	const put = l => {
		if (l.length) S.cfg.placed = l;
		else delete S.cfg.placed;
	};
	const change = o =>
		put(
			L().map((q, i) => {
				if (i !== sel) return q;
				const r = { ...q, ...o };
				if (!r.m) delete r.m;
				if (!r.d?.length) delete r.d;
				if (!r.t) delete r.t;
				return r;
			}),
		);
	const on = () => PN.cur?.id === 'place' && K.free();
	const redraw = () => PN.draw(true);
	const full = () => toast('That is all ' + MAXPLACED + ' items. Delete one to add another.');
	const live = () => wearPlaced(K.hero(), L(), spot);
	const done = () => {
		spot = {};
		show();
		commit();
	};

	// what can be done with an item
	function choose(i, s = 1, quiet) {
		if (i === sel && s === side) return;
		sel = i;
		side = s;
		lifting = false;
		tools();
		if (!quiet) redraw();
	}
	// Brings the camera close to the picked item, so there is something to hold on to
	let until = 0;
	const near = () => {
		if (!on() || !one()) return;
		/* somebody went on to another page in the meantime */ view.gz = 0.46;
		until = performance.now() + 1500;
		clearTimeout(peep);
		peep = setTimeout(clear, 800);
	};
	// When a hand or hair is in the way, the figure turns by the smallest step that shows the item
	let peep = 0;
	function clear() {
		const h = K.hero();
		const q = !G && on() && one() && h?.placed?.seen(sel, K.cam(), side);
		if (!q) return;
		const s = new Still(h, K.cam());
		for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4])
			if (s.open(q.world, a)) {
				view.gy = view.yaw + a;
				return;
			}
		toast('Something lies over it. On top brings it out.');
	}
	function add(k) {
		if (L().length >= MAXPLACED) return full();
		const h = K.hero();
		if (!h) return;
		const s = chest(h, L());
		if (!s) return;
		const g = view.gy;
		const front = 0.32;
		view.gy = front + Math.round((view.yaw - front) / 6.28319) * 6.28319;
		if (Math.abs(g - view.gy) < 0.9) view.gy = g;
		edit(c => {
			c.placed = [
				...(c.placed || []),
				{ k, ...noteOf(s, K.hero()), r: 0, s: ITEMS[k].r < 0.026 ? 2 : 1.4, l: 0, c: [...ITEMS[k].c] },
			];
		});
		sel = L().length - 1;
		side = 1;
		lifting = false;
		tools();
		redraw();
		K.settled().then(near);
	}
	function copy() {
		if (L().length >= MAXPLACED) return full();
		const q = { ...one(), c: [...one().c] };
		const s = q.p[0] > 0 ? -1 : 1;
		q.p = [q.p[0] + s * 260 * q.s, q.p[1] - 200 * q.s, q.p[2]];
		const f = find(K.hero(), q);
		if (f) Object.assign(q, noteOf(f, K.hero()));
		edit(c => {
			c.placed = [...c.placed, q];
		});
		sel = L().length - 1;
		side = 1;
		tools();
		redraw();
		near();
	}
	function remove() {
		const n = ITEMS[one().k].n;
		edit(() => put(L().filter((_, i) => i !== sel)));
		sel = -1;
		tools();
		redraw();
		toast(n + ' deleted. Undo brings it back.');
	}
	function front() {
		const h = K.hero();
		const s = find(h, one());
		const t = s && outermost(h, s);
		if (!t || t.mesh === s.mesh) return toast('It already lies on top.');
		edit(() => change(noteOf(t, h)));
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
		[
			'lift',
			'Lift',
			() => {
				lifting = !lifting;
				tools();
			},
			() => lifting,
		],
		['palette', 'Colour', () => PN.colour(), () => PN.mode === 'colour'],
		['front', 'On top', front],
		['bin', 'Delete', remove],
		['check', 'Done', () => choose(-1)],
	];
	// A picture of your own on a patch or a number plate, drawn on the same board as shirts
	function sketch() {
		const q = one();
		const I = q && ITEMS[q.k];
		if (!I?.ink) return;
		const was = JSON.stringify(L());
		const i = sel;
		const now = d => {
			sel = i;
			change({ d });
			live();
		};
		K.studio.open('placed', {
			list: q.d || [],
			name: I.n,
			colour: q.c[0],
			pen: q.c[2],
			tall: I.tall || 1,
			show: now,
			done: d => {
				if (d) {
					now(d);
					done();
				} else {
					put(JSON.parse(was));
					live();
					commit();
				}
				K.size();
				tools();
				redraw();
				near();
			},
		});
	}

	// on the stage
	const ring = el('i', { id: 'pring' });
	const knob = el('button', { id: 'pknob', 'aria-label': 'Drag to resize and turn' });
	const box = el('div', { id: 'pbtns', role: 'group', 'aria-label': 'This item' });
	const glass = el('canvas', { id: 'pglass', width: 264, height: 264 });
	const hint = el('p', { id: 'phint' });
	const wrap = el('div', { id: 'place', hidden: true }, ring, knob, box, glass, hint);
	knob.innerHTML = icon('spin');
	stage.append(wrap);
	glass.hidden = hint.hidden = true;
	let free = '';
	let still0 = null;
	const aside = () => {
		const v = !!one() && on();
		if (v ? still0 !== K.life() : still0) {
			still0 = v ? K.life() : null;
			K.calm(v);
		}
		const f = v ? (document.documentElement.classList.contains('placing-r') ? 'r' : 'l') : '';
		if (f === free) return;
		free = f;
		const s = stage.getBoundingClientRect();
		const g = id => $(id).getBoundingClientRect();
		const l = g('left');
		const r = g('right');
		K.sides(
			f === 'l' ? 114 : l.width ? l.right - s.left + 4 : 10,
			f === 'r' ? 114 : r.width ? s.right - r.left + 4 : 10,
		);
	};
	function tools() {
		const q = one();
		document.documentElement.classList.toggle('placing', !!q && on());
		aside();
		hint.classList.toggle('away', lifting);
		if (!q) return;
		if (lifting) {
			const i = el('input', {
				type: 'range',
				min: LIFT[0],
				max: LIFT[1],
				step: 0.0005,
				value: q.l / 1e4,
				'aria-label': 'Lift',
				oninput: () => {
					change({ l: Math.round(i.value * 1e4) });
					f();
					live();
				},
				onchange: done,
			});
			const f = () => i.style.setProperty('--f', ((i.value - LIFT[0]) / (LIFT[1] - LIFT[0])) * 100 + '%');
			f();
			box.className = 'lifting';
			box.replaceChildren(
				el('span', { textContent: 'In' }),
				i,
				el('span', { textContent: 'Out' }),
				btn('check', 'Done', () => {
					lifting = false;
					tools();
				}),
			);
		} else {
			box.className = stage.clientHeight < 285 ? 'low' : '';
			box.replaceChildren(
				...BTN.map(([k, t, fn, lit]) => {
					const b = btn(k, t, fn);
					if (lit) b.setAttribute('aria-pressed', lit());
					return b;
				}),
			);
		}
		at = null;
	}
	const btn = (k, t, fn) => {
		const b = el('button', { 'aria-label': t, onclick: fn });
		b.innerHTML = icon(k);
		b.append(el('span', { textContent: t }));
		return b;
	};
	// Ring, knob and buttons follow the item
	let posed = false;
	let kind = null;
	function pose() {
		if (kind !== S.cfg.kind) {
			const first = kind === null;
			kind = S.cfg.kind;
			if (!first && one()) {
				sel = -1;
				lifting = false;
				tools();
				if (on()) redraw();
			}
		}
		const v = on() && !!one();
		if (v !== posed) {
			posed = v;
			v ? workPose.on('place') : workPose.off('place');
		}
	}
	let at = null;
	function handles() {
		pose();
		const h = K.hero();
		const show = on() && one() && h?.placed;
		const q = show && h.placed.seen(sel, K.cam(), side);
		wrap.hidden = !on();
		if (free && !on()) {
			document.documentElement.classList.remove('placing');
			aside();
		}
		ring.hidden = knob.hidden = box.hidden = !q;
		if (!q) return;
		const w = stage.clientWidth;
		const H = stage.clientHeight;
		const x = ((q.x + 1) / 2) * w;
		const y = ((1 - q.y) / 2) * H;
		const r = clip((q.r * H) / 2 + 7, [28, H * 0.42]);
		const kr = (r + 13) * 0.7071;
		ring.style.cssText = `translate:${(x - r).toFixed(1)}px ${(y - r).toFixed(1)}px;width:${(r * 2).toFixed(1)}px;height:${(r * 2).toFixed(1)}px`;
		ring.classList.toggle('far', q.facing < 0);
		if (G) until = 0;
		if (performance.now() < until) K.lean((q.y + 0.14) * 0.035);
		const busy = !!G?.moved;
		const low = y + kr + 26 > H - 26;
		hint.classList.toggle('away', busy || lifting);
		aside();
		if (busy && G.mode === 'drag') {
			const p = P.get(G.id);
			const r = cvs.getBoundingClientRect();
			const k = p ? (p[1] - r.top < 34 ? 1 : r.bottom - p[1] < 34 ? -1 : 0) : 0;
			view.finger = k ? 0 : 1;
			if (k) {
				K.lean(k * 0.004);
				slide(p[0] + G.dx, p[1] + G.dy);
			}
		}
		knob.hidden = busy && G.mode !== 'knob';
		box.hidden = busy;
		if (G?.mode !== 'knob')
			knob.style.translate = `${(x + kr - 22).toFixed(1)}px ${(low ? y - kr - 22 : y + kr - 22).toFixed(1)}px`;
		if (busy) {
			at = null;
			return;
		}
		if (at && Math.hypot(at.x - x, at.y - y) < 16 && Math.abs(at.r - r) < 14 && at.w === w && at.h === H)
			return;
		at = { x, y, r, w, h: H };
		const bw = box.offsetWidth;
		const bh = box.offsetHeight;
		const top = view.box.t;
		const right = !lifting && x - r < bw + 14;
		const bx = lifting ? clip(x - bw / 2, [6, w - bw - 6]) : right ? w - bw - 8 : 8;
		document.documentElement.classList.toggle('placing-r', right);
		const by = lifting ? (y + r + 34 + bh < H - 20 ? y + r + 34 : y - r - bh - 14) : top;
		box.style.translate = `${bx.toFixed(0)}px ${by.toFixed(0)}px`;
	}
	// While a finger covers the item, a round picture above the finger shows what is under it
	function lens() {
		const g = G?.moved && G.mode === 'drag' && G.touch ? P.get(G.id) : null;
		glass.hidden = !g;
		if (!g) return;
		const r = cvs.getBoundingClientRect();
		const k = cvs.width / r.width;
		const q = K.hero().placed?.seen(sel, K.cam(), side);
		if (!q) return;
		const x = ((q.x + 1) / 2) * r.width;
		const y = ((1 - q.y) / 2) * r.height;
		const R = 46;
		const c = glass.getContext('2d');
		c.clearRect(0, 0, 264, 264);
		c.fillStyle = stage.style.background || '#1a1a21';
		c.fillRect(0, 0, 264, 264);
		c.drawImage(cvs, (x - R) * k, (y - R) * k, R * 2 * k, R * 2 * k, 0, 0, 264, 264);
		const fx = g[0] - r.left;
		const fy = g[1] - r.top;
		const up = fy > 178;
		glass.style.translate = `${clip(up ? fx - 66 : fx > r.width / 2 ? fx - 190 : fx + 58, [6, r.width - 138]).toFixed(0)}px ${clip(up ? fy - 172 : fy - 66, [6, r.height - 138]).toFixed(0)}px`;
	}

	// fingers and mouse
	const ndc = (x, y) => {
		const r = cvs.getBoundingClientRect();
		return [((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2];
	};
	const pick = (x, y, px) =>
		K.hero() ? pickPlaced(K.hero(), K.cam(), ...ndc(x, y), (px / cvs.clientHeight) * 2, sel) : null;
	const middle = () => {
		const q = K.hero()?.placed?.seen(sel, K.cam(), side);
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
		const m = side < 0 && o.p ? { ...o, p: [-o.p[0], o.p[1], o.p[2]], n: [-o.n[0], o.n[1], o.n[2]] } : o;
		if (side < 0 && 'r' in m) m.r = -m.r;
		change(m);
	};
	const sided = () => (side < 0 ? twinOf(one()) : one());
	const turned = () => (side < 0 ? -one().r : one().r);
	const spotNow = () => K.hero().placed?.units.find(u => u.i === sel && u.side === side)?.s;
	// Moves the item to what is under a point of the screen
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
			const o = noteOf(s, h);
			tell({ ...o, r: angleFor(h, s, G.a, o) });
		}
		spot = side > 0 ? { [sel]: s } : {};
		live();
	}
	const span = () => {
		const [a, b] = [...P.values()];
		return [Math.hypot(a[0] - b[0], a[1] - b[1]), (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI];
	};
	const scale = (s, a) => {
		const h = K.hero();
		const t = spotNow();
		if (!t) return;
		tell({ s: Math.round(clip(s, SIZE) * 100) / 100, r: angleFor(h, t, a, sided()) });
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
			s: one().s,
			was: JSON.stringify(L()),
			...more,
		};
	}

	function down(e) {
		until = 0;
		if (!on()) return false;
		P.set(e.pointerId, [e.clientX, e.clientY]);
		if (G) {
			if (G.mode === 'drag' && P.size === 2) {
				const [d, a] = span();
				const was = G;
				begin('pinch', e, { d0: d, a0: a, was: was.was, moved: was.moved });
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
		if (e.button === 2) {
			if (!one()) return false;
			begin('spin', e);
			return true;
		}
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
			slide(e.clientX + G.dx, e.clientY + G.dy);
		} else if (G.mode === 'pinch' && P.size > 1) {
			const [d, a] = span();
			if (!G.moved && Math.abs(d - G.d0) < 5 && Math.abs(turn(a - G.a0)) < 4) return true;
			G.moved = true;
			scale((G.s * d) / G.d0, G.a - turn(a - G.a0));
		} else if (G.mode === 'spin') {
			G.moved = true;
			scale(G.s, G.a - (e.clientX - G.x) * 0.8);
		}
		return true;
	}
	function up(e) {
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
			told();
			redraw();
			K.settled().then(() => {
				const m = middle();
				const r = cvs.getBoundingClientRect();
				if (m && !G && (m[1] - r.top < 76 || r.bottom - m[1] < 64)) near();
			});
		}
		return true;
	}
	const turn = v => ((((v + 180) % 360) + 360) % 360) - 180;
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
		scale(
			(G.s * Math.max(8, Math.hypot(x, y))) / G.d0,
			G.a - turn((Math.atan2(y, x) * 180) / Math.PI - G.a0),
		);
	};
	knob.onpointerup = knob.onpointercancel = up;
	let wheeling = 0;
	function wheel(e) {
		if (!on() || !one()) return false;
		const m = middle();
		if (!m || Math.hypot(e.clientX - m[0], e.clientY - m[1]) > m[2] + 70) return false;
		change({ s: Math.round(clip(one().s * Math.exp(-e.deltaY * 0.001), SIZE) * 100) / 100 });
		live();
		clearTimeout(wheeling);
		wheeling = setTimeout(() => {
			done();
			told();
		}, 350);
		return true;
	}
	function key(e) {
		if (!on() || !one()) return false;
		if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) {
			edit(() => change({ r: turn(one().r + (e.shiftKey ? 15 : -15)) }));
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
	// A tap that is not on an item lets go of the one in hand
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
		PN.open('gear', 'place');
		tools();
		return true;
	}

	// first time
	const told = () => {
		if (!hint.hidden) {
			hint.hidden = true;
			write('oc-placed', 1);
		}
	};
	const teach = () => {
		if (read('oc-placed', 0) || !hint.hidden) return;
		hint.textContent = matchMedia('(pointer:coarse)').matches
			? 'Drag to move. Two fingers resize and turn.'
			: 'Drag to move. Wheel for size, right button to turn.';
		hint.hidden = false;
	};

	// pictures of the items
	const pics = new Map();
	let queue = [];
	let going = false;
	let set = null;
	const scene = () => {
		if (set) return set;
		const s = new THREE.Scene();
		const c = new THREE.PerspectiveCamera(18, 1, 0.01, 10);
		const g = new THREE.BufferGeometry();
		const m = new THREE.Mesh(g, paintOf(headU()));
		const sun = K.lights(s);
		m.frustumCulled = false;
		s.add(m);
		return (set = { s, c, m, sun });
	};
	// the item as it is worn, a little from the side
	function draw(k, c, q0) {
		if (ITEMS[k].decal)
			return picture(ITEMS[k], { ...q0, c }, 144, el('canvas', { width: 144, height: 144 }));
		const own = inkFor(q0);
		const { s, c: cam, m } = scene();
		const S0 = ITEMS[k].shape(!!own);
		const g = new THREE.BufferGeometry();
		const n = S0.n;
		const cols = c.map(h => new THREE.Color(h));
		const C = new Float32Array(n * 3);
		const U = new Float32Array(n * 2);
		for (let i = 0; i < n; i++) {
			(cols[S0.dye[i]] || cols[0]).toArray(C, i * 3);
			U[i * 2] = S0.reg[i];
			U[i * 2 + 1] = 0.5;
		}
		g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(S0.pos), 3));
		g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(S0.nor), 3));
		const A = new Float32Array(n * 3);
		if (own)
			for (let i = 0; i < n; i++)
				if (S0.reg[i] === 7) {
					A[i * 3] = (S0.pos[i * 3] / ITEMS[k].ink) * 0.5 + 0.5;
					A[i * 3 + 1] = (S0.pos[i * 3 + 1] / ITEMS[k].ink) * 0.5 + 0.5;
				}
		g.setAttribute('aRest', new THREE.BufferAttribute(A, 3));
		const dec = m.material.userData.u.tDecal;
		const blank = dec.value;
		if (own) dec.value = own;
		g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
		g.setAttribute('color', new THREE.BufferAttribute(C, 3));
		g.setIndex(S0.idx);
		g.computeBoundingBox();
		const B = g.boundingBox;
		const mid = B.getCenter(new THREE.Vector3());
		const z = B.getSize(new THREE.Vector3());
		const I = ITEMS[k];
		const thin = !I.look && !I.level && Math.max(z.x, z.y) > 2.1 * Math.min(z.x, z.y);
		const r = (Math.max(z.x, z.y, z.z * 0.9) / 2) * (thin ? 1.0 : I.look ? 1.42 : I.level ? 1.12 : 1.28);
		const w = thin ? (z.x > z.y ? 0.62 : -0.55) : 0;
		m.geometry.dispose();
		m.geometry = g;
		m.scale.setScalar(0.1 / r);
		const q = mid.multiplyScalar(0.1 / r);
		const d = 0.1 / Math.tan((9 * Math.PI) / 180);
		m.rotation.z = w;
		q.applyAxisAngle(new THREE.Vector3(0, 0, 1), w);
		const [lx, ly, lz] = I.look || [0.34, 0.2, 0.92];
		cam.up.set(0, I.look ? 0 : 1, I.look ? 1 : 0);
		cam.position.set(q.x + d * lx, q.y + d * ly, q.z + d * lz);
		cam.lookAt(q);
		cam.updateMatrixWorld();
		const out = K.snap(s, cam, 144);
		if (own) {
			dec.value = blank;
			own.dispose();
		}
		return out;
	}
	function pic(k, c = ITEMS[k].c, q = null) {
		const id = k + c.join() + (q?.t || '') + (q?.d ? JSON.stringify(q.d) : '');
		const v = el('canvas', { width: 144, height: 144, class: 'pic' });
		const lay = p => v.getContext('2d').drawImage(p, 0, 0);
		if (pics.has(id)) {
			lay(pics.get(id));
			return v;
		}
		queue.push(() => {
			if (!v.isConnected) return;
			if (!pics.has(id)) {
				if (pics.size > 80) pics.delete(pics.keys().next().value);
				pics.set(id, draw(k, c, q));
			}
			lay(pics.get(id));
		});
		if (!going) {
			going = true;
			const next = () => {
				const f = queue.shift();
				if (!f) {
					going = false;
					set?.sun.dispose();
					return;
				}
				try {
					f();
				} catch (e) {
					console.error('item picture', e);
				}
				setTimeout(next, 12);
			};
			setTimeout(next, 30);
		}
		return v;
	}

	// the page in the panel
	function page(T) {
		if (!one()) sel = -1;
		tools();
		const q = one();
		if (L().length) teach();
		const worn = L().length
			? [
					T.h3('On the character, ' + L().length + ' of ' + MAXPLACED),
					el(
						'div',
						{ class: 'tiles six' },
						L().map((q, i) =>
							PN.tile(
								i,
								ITEMS[q.k].n,
								i === sel,
								() => {
									choose(i === sel ? -1 : i);
									if (one()) {
										face();
										near();
									}
								},
								pic(q.k, q.c, q),
							),
						),
					),
				]
			: [T.note('Pick something. It lands on the chest, then drag it anywhere.')];
		const sl =
			q &&
			T.fine([
				T.range(
					'Size',
					() => (one().s < 1 ? (one().s - 1) / 0.7 : (one().s - 1) / 3),
					v => {
						change({ s: Math.round((v < 0 ? 1 + v * 0.7 : 1 + v * 3) * 100) / 100 });
					},
					0,
					-1,
					live,
				),
				T.range(
					'Turn',
					() => one().r / 180,
					v => change({ r: Math.round(v * 180) }),
					0,
					-1,
					live,
				),
				T.range(
					'Lift',
					() => one().l / 1e4 / (one().l < 0 ? -LIFT[0] : LIFT[1]),
					v => change({ l: Math.round(v * (v < 0 ? -LIFT[0] : LIFT[1]) * 1e4) }),
					0,
					-1,
					live,
				),
			]);
		const say =
			q && ITEMS[q.k].words && !q.d
				? el('input', {
						type: 'text',
						class: 'words',
						maxLength: 6,
						value: q.t || '',
						placeholder: 'Number or letters',
						'aria-label': 'Number or letters on the plate',
						autocomplete: 'off',
						spellcheck: false,
						oninput: e => {
							change({ t: word(e.target.value) });
							live();
						},
						onchange: done,
						onkeydown: e => {
							if (e.key === 'Enter') e.target.blur();
						},
					})
				: null;
		const p = T.page(...worn, ...(say ? [say] : []), ...(sl ? [sl] : []), T.h3('Add'), groups(), shelf);
		fill();
		return p;
	}
	let only = 'All';
	const shelf = el('div', { class: 'tiles' });
	const fill = () =>
		shelf.replaceChildren(
			...GROUPS.filter(g => only === 'All' || g === only)
				.flatMap(g => Object.keys(ITEMS).filter(k => ITEMS[k].tag === g))
				.map(k => PN.tile(k, ITEMS[k].n, false, () => add(k), pic(k))),
		);
	const groups = () => {
		const g = el(
			'div',
			{ class: 'ftags', role: 'group', 'aria-label': 'Show' },
			['All', ...GROUPS].map(t => {
				const b = el('button', {
					textContent: t === 'Shapes' ? 'Symbols' : t,
					onclick: () => {
						only = t;
						for (const q of g.children) q.setAttribute('aria-pressed', q === b);
						fill();
					},
				});
				b.setAttribute('aria-pressed', t === only);
				return b;
			}),
		);
		return g;
	};
	// Turns the figure so that the picked item is in view
	const face = () => {
		const n = one().n;
		const g = -Math.atan2(n[0], n[2]) * 0.85;
		if (Math.hypot(n[0], n[2]) > 30) view.gy = g + Math.round((view.yaw - g) / 6.28319) * 6.28319;
	};
	const dock = () => {
		const q = one();
		return q
			? {
					cols: ITEMS[q.k].cols,
					first: () => ITEMS[q.k].c,
					get: i => one()?.c[i] || '#ffffff',
					set: (i, h) => {
						change({ c: one().c.map((v, j) => (j === i ? h : v)) });
					},
					how: live,
					sketch: ITEMS[q.k].ink ? sketch : null,
				}
			: null;
	};
	return {
		down,
		move,
		up,
		wheel,
		key,
		tap,
		handles,
		lens,
		page,
		dock,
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
		ITEMS,
		add,
		choose,
	};
}
