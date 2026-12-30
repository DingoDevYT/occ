// The design studio: a flat, smooth drawing board for each part of a garment (or the face), with the character wearing it live beside it
import * as THREE from 'three';
import { H } from '../z/avatar.js';
import {
	inkTo,
	sideCanvas,
	hitInk,
	boxOf,
	stampPic,
	DRAW,
	FONTS,
	PARTS,
	area,
	flat,
	unroll,
} from '../z/ink.js';
import { markings } from '../z/face.js';
import { layers, tex, CLEAR } from './prints.js';
import { icon } from './icons.js';
const S = 1024;
const L = 512;
const TOOLS = [
	['pen', 'pen', 'Brush'],
	['rubber', 'rubber', 'Rubber'],
	['fill', 'fill', 'Fill'],
	['seg', 'line', 'Line'],
	['box', 'box', 'Box'],
	['oval', 'oval', 'Oval'],
	['stamp', 'star', 'Shapes'],
	['text', 'text', 'Words'],
	['move', 'hand', 'Move'],
	['pick', 'pick', 'Pick colour'],
];
const SHAPES = [
	['star', 'Star'],
	['heart', 'Heart'],
	['bolt', 'Bolt'],
	['moon', 'Moon'],
	['flame', 'Flame'],
	['flower', 'Flower'],
	['skull', 'Skull'],
	['smile', 'Smiley'],
	['paw', 'Paw'],
	['cat', 'Cat face'],
	['eye', 'Eye'],
	['cross', 'Cross'],
	['check', 'Checks'],
];
// Fewer points, same line: drops points that sit on the way between their neighbours
const thin = p => {
	const n = p.length / 2;
	if (n < 3) return p.map(Math.round);
	const keep = new Uint8Array(n);
	keep[0] = keep[n - 1] = 1;
	const go = (a, b) => {
		let m = 0;
		let k = -1;
		const x = p[a * 2];
		const y = p[a * 2 + 1];
		const dx = p[b * 2] - x;
		const dy = p[b * 2 + 1] - y;
		const l = Math.hypot(dx, dy);
		for (let i = a + 1; i < b; i++) {
			const d = l
				? Math.abs((p[i * 2] - x) * dy - (p[i * 2 + 1] - y) * dx) / l
				: Math.hypot(p[i * 2] - x, p[i * 2 + 1] - y);
			if (d > m) {
				m = d;
				k = i;
			}
		}
		if (m > 1.3) {
			keep[k] = 1;
			go(a, k);
			go(k, b);
		}
	};
	go(0, n - 1);
	const o = [];
	for (let i = 0; i < n; i++) if (keep[i]) o.push(Math.round(p[i * 2]), Math.round(p[i * 2 + 1]));
	return o;
};
const pair = (s, n) => {
	const p = [...s.p];
	for (let i = 0; i < p.length; i += 2) p[i] = 1000 - p[i];
	return { ...s, p, m: 1, ...(s.r ? { r: -s.r } : {}), ...(n ? {} : {}) };
};

export function studio(K) {
	// K: what the page shares
	const { el, toast } = K;
	const box = K.box;
	let on = null;
	const T = {
		tool: 'pen',
		c: '#ff4fa8',
		b: '#ffffff',
		w: 26,
		solid: true,
		shape: 'star',
		words: 'OC',
		font: 'block',
		mirror: false,
		grid: false,
	};
	const list = () => on.list;
	const put = l => {
		on.list = l;
	};
	const push = s => {
		const q = on.part ? { ...s, s: on.part } : { ...s };
		if (list().length > 296) {
			toast('This design is full. Rub something out or clear a part first.');
			return false;
		}
		put([...list(), q]);
		return true;
	};
	const mark = () => {
		on.undo.push(on.last);
		if (on.undo.length > 60) on.undo.shift();
		on.redo = [];
		on.last = list();
		buttons();
	};
	const add = s => {
		if (!push(s)) return;
		if (T.mirror && !(s.k && Math.abs(s.p[0] - 500) < 12 && s.p.length === 2)) push(pair(s));
		inkTo(on.ink.getContext('2d', { willReadFrequently: true }), on.list.slice(on.last.length), S, on.part);
		mark();
		worn();
		paint();
	};
	const replay = () => {
		sideCanvas(list(), on.part, S, on.ink);
		worn();
		paint();
	};
	// the board
	const cv = el('canvas', { class: 'board', 'aria-label': 'Drawing board' });
	const view = { s: 1, x: 0, y: 0 };
	let need = 0;
	const paint = () => {
		need ||= requestAnimationFrame(() => {
			need = 0;
			if (on) frame();
		});
	};
	const fit = () => {
		const r = cv.getBoundingClientRect();
		const d = Math.min(2, devicePixelRatio || 1);
		const W = Math.max(2, Math.round(r.width * d));
		const Hh = Math.max(2, Math.round(r.height * d));
		on.k = (Math.min(W, Hh) / 1000) * view.s;
		on.ox = W / 2 - 500 * on.k + view.x * d;
		on.oy = Hh / 2 - 500 * on.k + view.y * d;
		on.d = d;
		return [r, d, W, Hh];
	};
	function frame() {
		const [, d, W, Hh] = fit();
		if (cv.width !== W || cv.height !== Hh) {
			cv.width = W;
			cv.height = Hh;
		}
		const g = cv.getContext('2d');
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.fillStyle = '#2f3340';
		g.fillRect(0, 0, W, Hh);
		const q = on.k;
		g.setTransform(q, 0, 0, q, on.ox, on.oy);
		g.fillStyle = '#3b4050';
		g.fillRect(0, 0, 1000, 1000);
		g.imageSmoothingQuality = 'high';
		const b = on.back[on.part];
		if (b) g.drawImage(b, 0, 0, 1000, 1000);
		g.save();
		if (b && on.slot !== 'face') {
			on.mask ||= document.createElement('canvas');
			on.mask.width = on.mask.height = S;
			const m = on.mask.getContext('2d');
			m.drawImage(b, 0, 0, S, S);
			m.globalCompositeOperation = 'source-in';
			m.drawImage(on.ink, 0, 0);
			g.globalAlpha = 0.22;
			g.drawImage(on.ink, 0, 0, 1000, 1000);
			g.globalAlpha = 1;
			g.drawImage(on.mask, 0, 0, 1000, 1000);
		} else g.drawImage(on.ink, 0, 0, 1000, 1000);
		g.restore();
		if (on.wip) {
			g.save();
			const k = 1000 / S;
			g.scale(k, k);
			if (on.wip.e) {
				g.strokeStyle = '#ffffff';
				g.globalAlpha = 0.55;
				inkTo(
					g,
					[{ ...on.wip, e: 0, c: '#ffffff' }, ...(T.mirror ? [{ ...pair(on.wip), e: 0, c: '#ffffff' }] : [])],
					S,
					0,
				);
			} else if (on.wip.k !== 'fill') inkTo(g, [on.wip, ...(T.mirror ? [pair(on.wip)] : [])], S, 0);
			g.restore();
		}
		g.lineWidth = (1 / q) * d;
		if (T.grid || T.mirror) {
			g.strokeStyle = '#ffffff66';
			g.beginPath();
			if (T.grid)
				for (let i = 1; i < 10; i++) {
					g.moveTo(i * 100, 0);
					g.lineTo(i * 100, 1000);
					g.moveTo(0, i * 100);
					g.lineTo(1000, i * 100);
				}
			g.stroke();
			g.strokeStyle = '#d9ff3a';
			g.lineWidth = (2 / q) * d;
			g.beginPath();
			g.moveTo(500, 0);
			g.lineTo(500, 1000);
			g.stroke();
		}
		const s = on.sel >= 0 && list()[on.sel];
		if (s) {
			const [a, b2, c, e] = boxOf(s);
			g.strokeStyle = '#d9ff3a';
			g.lineWidth = (2.5 / q) * d;
			g.setLineDash([(10 / q) * d, (7 / q) * d]);
			g.strokeRect(a, b2, c - a, e - b2);
			g.setLineDash([]);
		}
	}
	// the character wearing it
	let t0 = 0;
	let late = 0;
	function worn(now) {
		clearTimeout(late);
		const t = performance.now();
		if (now !== true && t - t0 < 90) {
			late = setTimeout(() => on && worn(true), 95);
			return;
		}
		t0 = t;
		if (on.own) {
			on.own.show?.(list());
			return;
		}
		if (on.slot === 'face') {
			K.hero()?.remark?.({ ...K.bodyLook(K.S.cfg), paint: list() });
			return;
		}
		const g = on.live.getContext('2d');
		const x = (on.part % 2) * L;
		const y = (on.part >> 1) * L;
		g.clearRect(x, y, L, L);
		g.drawImage(on.ink, x, y, L, L);
		on.tex.needsUpdate = true;
	}
	const dress = () => {
		if (!on || on.own || on.slot === 'face') return;
		for (const m of K.hero()?.meshes || [])
			if (m.userData.key === on.slot) {
				const u = m.material.userData.u;
				if (u) {
					u.tDecal.value = on.tex;
					u.uDec.value.set(on.lit ? on.part + 1 : 0, 0, 0, 0);
				}
			}
	};
	const aim = () => {
		if (on.own) return;
		K.view.zone =
			on.slot === 'wholehead' || on.slot === 'hat'
				? 'head'
				: on.slot === 'cape' || on.slot === 'tail'
					? 'full'
					: on.slot === 'face'
						? 'face'
						: on.slot === 'legs'
							? 'legs'
							: 'chest';
		K.view.gz = 1;
		K.view.gp = 0.04;
		const g =
			(on.slot === 'cape'
				? [Math.PI + 0.12]
				: on.slot === 'tail'
					? [-1.35, 1.35]
					: [0.12, Math.PI + 0.12, -1.25, 1.25])[on.part] ?? 0;
		K.view.gy = g + Math.round((K.view.yaw - g) / 6.28319) * 6.28319;
	};
	// A flat picture of the real garment part, so what you draw lands where you see it
	function template(part) {
		const hero = K.hero();
		if (on.own) {
			const c = document.createElement('canvas');
			const g = c.getContext('2d');
			const h = 500 * on.own.tall;
			c.width = c.height = 256;
			g.scale(0.256, 0.256);
			g.fillStyle = on.own.colour;
			g.beginPath();
			g.roundRect(4, 504 - h, 992, h * 2 - 8, 90);
			g.fill();
			return c;
		}
		if (on.slot === 'face') return faceTemplate();
		const A = on.A;
		const sc = new THREE.Scene();
		const sun = K.lights(sc);
		let any = 0;
		const own = [];
		for (const m of hero.meshes) {
			if (m.userData.key !== on.slot || !m.visible) continue;
			const g = m.geometry;
			const R = g.attributes.aRest;
			const n = R.count;
			const P = new Float32Array(n * 3);
			const pt = new Int8Array(n);
			const N = new Float32Array(n * 3);
			for (let i = 0; i < n; i++) {
				const x = R.getX(i);
				const y = R.getY(i);
				const z = R.getZ(i);
				const q = flat(A, [x, y, z]);
				pt[i] = q[0];
				P[i * 3] = q[1] - 0.5;
				P[i * 3 + 1] = q[2] - 0.5;
				P[i * 3 + 2] =
					(A.box
						? A.mode === 'z'
							? -z
							: [x, -x][part]
						: A.head
							? [z, -z, x, -x][part]
							: part === 0
								? z
								: part === 1
									? -z
									: Math.hypot(z - A.s[2], y - A.s[1])) * 0.5;
				N[i * 3 + 1] = 0.55;
				N[i * 3 + 2] = 0.83;
			}
			if (A.roll) {
				const U = unroll(hero.av.list.filter(p => p.key === on.slot && p.idx.length));
				if (U.length === n * 3)
					for (let i = 0; i < n; i++) {
						const s = U[i * 3 + 2];
						pt[i] = s > 0 ? 0 : 1;
						P[i * 3] = (part ? 1 - U[i * 3] : U[i * 3]) - 0.5;
						P[i * 3 + 1] = U[i * 3 + 1] - 0.5;
						P[i * 3 + 2] = (part ? -s : s) * 0.5;
					}
			}
			const I = g.index.array;
			const J = [];
			for (let i = 0; i < I.length; i += 3) {
				const a = I[i];
				const b = I[i + 1];
				const c = I[i + 2];
				if ((pt[a] === part) + (pt[b] === part) + (pt[c] === part) < 2) continue;
				if (
					part > 1 &&
					!A.head &&
					!A.box &&
					Math.max(P[a * 3], P[b * 3], P[c * 3]) - Math.min(P[a * 3], P[b * 3], P[c * 3]) > 0.3
				)
					continue;
				const l = Math.max(Math.abs(P[a * 3]), Math.abs(P[a * 3 + 1]));
				if (l > 0.9) continue;
				const w =
					(P[b * 3] - P[a * 3]) * (P[c * 3 + 1] - P[a * 3 + 1]) -
					(P[c * 3] - P[a * 3]) * (P[b * 3 + 1] - P[a * 3 + 1]);
				w >= 0 ? J.push(a, b, c) : J.push(a, c, b);
			}
			if (!J.length) continue;
			any += J.length;
			const G = new THREE.BufferGeometry();
			G.setAttribute('position', new THREE.BufferAttribute(P, 3));
			G.setAttribute('normal', new THREE.BufferAttribute(N, 3));
			G.setAttribute('aRest', R);
			G.setAttribute('uv', g.attributes.uv);
			G.setIndex(J);
			const M = new THREE.Mesh(G, m.material);
			M.frustumCulled = false;
			sc.add(M);
			own.push(G);
		}
		if (any < 90) return null;
		const was = [];
		for (const m of hero.meshes)
			if (m.userData.key === on.slot && m.material.userData.u) {
				const u = m.material.userData.u;
				was.push([u, u.tDecal.value, u.uDec.value.x]);
				u.tDecal.value = CLEAR;
				u.uDec.value.x = 0;
			}
		const cam = new THREE.PerspectiveCamera((2 * Math.atan(0.5 / 12) * 180) / Math.PI, 1, 6, 20);
		cam.position.z = 12;
		const c = K.snap(sc, cam, 900);
		sun.dispose();
		for (const [u, t, x] of was) {
			u.tDecal.value = t;
			u.uDec.value.x = x;
		}
		for (const g of own) {
			g.deleteAttribute('aRest');
			g.deleteAttribute('uv');
			g.dispose();
		}
		return c;
	}
	function faceTemplate() {
		const hero = K.hero();
		const dec = markings(null, hero.av.E, [{ c: '#000000', w: 2, p: [0, 0] }]);
		dec.tex.dispose();
		const D = dec.dec;
		const sc = new THREE.Scene();
		const own = [];
		const sun = K.lights(sc);
		for (const m of hero.meshes) {
			if (m.userData.key !== 'body' || !hero.face.includes(m) || m.renderOrder === 9 || m.visible === false)
				continue;
			const g = m.geometry;
			const R = g.attributes.aRest;
			const n = R.count;
			const P = new Float32Array(n * 3);
			const N = new Float32Array(n * 3);
			for (let i = 0; i < n; i++) {
				P[i * 3] = (R.getX(i) - D[0]) / D[2];
				P[i * 3 + 1] = (R.getY(i) - D[1]) / D[3];
				P[i * 3 + 2] = R.getZ(i) * 2;
				N[i * 3 + 1] = 0.45;
				N[i * 3 + 2] = 0.89;
			}
			const G = new THREE.BufferGeometry();
			G.setAttribute('position', new THREE.BufferAttribute(P, 3));
			G.setAttribute('normal', new THREE.BufferAttribute(N, 3));
			G.setAttribute('aRest', R);
			G.setAttribute('uv', g.attributes.uv);
			G.setIndex(g.index);
			const M = new THREE.Mesh(G, m.material);
			M.renderOrder = m.renderOrder;
			M.frustumCulled = false;
			sc.add(M);
			own.push(G);
		}
		const was = [];
		for (const m of hero.faces || []) {
			const u = m.material.userData.u;
			was.push([u, u.tDecal.value]);
			u.tDecal.value = CLEAR;
		}
		const cam = new THREE.PerspectiveCamera((2 * Math.atan(0.5 / 12) * 180) / Math.PI, 1, 6, 20);
		cam.position.z = 12;
		const c = K.snap(sc, cam, 900);
		sun.dispose();
		for (const [u, t] of was) u.tDecal.value = t;
		for (const g of own) {
			g.deleteAttribute('aRest');
			g.deleteAttribute('uv');
			g.setIndex(null);
			g.dispose();
		}
		return c;
	}
	// fingers
	const ptr = new Map();
	let pinch = null;
	const at = e => {
		const [r] = fit();
		return [((e.clientX - r.left) * on.d - on.ox) / on.k, ((e.clientY - r.top) * on.d - on.oy) / on.k];
	};
	cv.onpointerdown = e => {
		cv.setPointerCapture(e.pointerId);
		ptr.set(e.pointerId, [e.clientX, e.clientY]);
		if (ptr.size === 2) {
			on.wip = null;
			on.drag = null;
			const [a, b] = [...ptr.values()];
			pinch = {
				d: Math.hypot(a[0] - b[0], a[1] - b[1]),
				x: (a[0] + b[0]) / 2,
				y: (a[1] + b[1]) / 2,
				s: view.s,
				vx: view.x,
				vy: view.y,
			};
			paint();
			return;
		}
		if (ptr.size > 1) return;
		const p = at(e);
		const t = T.tool;
		on.from = p;
		if (t === 'pen' || t === 'rubber') {
			on.wip = { c: T.c, w: T.w, p: [...p], ...(t === 'rubber' ? { e: 1 } : {}) };
			paint();
		} else if (t === 'fill') {
			if (p[0] > 0 && p[0] < 1000 && p[1] > 0 && p[1] < 1000)
				add({ k: 'fill', c: T.c, p: p.map(Math.round) });
		} else if (t === 'seg' || t === 'box' || t === 'oval') {
			on.wip = { k: t, c: T.c, w: t === 'seg' || !T.solid ? T.w : 0, p: [...p, ...p] };
		} else if (t === 'stamp' || t === 'text') {
			on.wip =
				t === 'stamp'
					? { k: T.shape, c: T.c, b: T.b, w: 90 + T.w * 4, p: [...p] }
					: { k: 'text', c: T.c, b: T.b, t: T.words || 'OC', f: T.font, w: 160 + T.w * 5, p: [...p] };
			paint();
		} else if (t === 'move') {
			on.sel = hitInk(list(), on.part, ...p);
			if (on.sel >= 0) on.drag = { i: on.sel, s: list()[on.sel], p };
			options();
			paint();
		} else if (t === 'pick') {
			const g = cv.getContext('2d');
			const r = cv.getBoundingClientRect();
			const d = g.getImageData(
				Math.round((e.clientX - r.left) * on.d),
				Math.round((e.clientY - r.top) * on.d),
				1,
				1,
			).data;
			T.c = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('');
			T.tool = 'pen';
			tools();
			swatches();
			options();
		}
	};
	cv.onpointermove = e => {
		if (!ptr.has(e.pointerId)) return;
		ptr.set(e.pointerId, [e.clientX, e.clientY]);
		if (pinch && ptr.size === 2) {
			const [a, b] = [...ptr.values()];
			const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
			const x = (a[0] + b[0]) / 2;
			const y = (a[1] + b[1]) / 2;
			view.s = Math.min(9, Math.max(1, (pinch.s * d) / pinch.d));
			const r = cv.getBoundingClientRect();
			const k = view.s / pinch.s;
			const cx = pinch.x - r.left - r.width / 2;
			const cy = pinch.y - r.top - r.height / 2;
			view.x = x - pinch.x + cx - (cx - pinch.vx) * k;
			view.y = y - pinch.y + cy - (cy - pinch.vy) * k;
			if (view.s === 1) view.x = view.y = 0;
			paint();
			return;
		}
		if (pinch) return;
		const w = on.wip;
		if (w && !w.k) {
			for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
				const p = at(q);
				const v = on.wip;
				const n = v.p.length;
				if (Math.hypot(v.p[n - 2] - p[0], v.p[n - 1] - p[1]) > 1.5) v.p.push(...p);
				if (n > 1590) {
					on.wip = { ...v, p: [...p] };
					add({ ...v, p: thin(v.p) });
				}
			}
			paint();
			return;
		}
		const p = at(e);
		if (w && w.p.length === 4) {
			let [x, y] = p;
			if (e.shiftKey) {
				const m = Math.max(Math.abs(x - w.p[0]), Math.abs(y - w.p[1]));
				x = w.p[0] + Math.sign(x - w.p[0]) * m;
				y = w.p[1] + Math.sign(y - w.p[1]) * m;
			}
			w.p[2] = x;
			w.p[3] = y;
			paint();
			return;
		}
		if (w) {
			const dx = p[0] - on.from[0];
			const dy = p[1] - on.from[1];
			const d = Math.hypot(dx, dy);
			if (d > 14) {
				w.w = Math.min(1500, d * 2.3);
				w.r = Math.round((Math.atan2(dx, -dy) * 180) / Math.PI / 5) * 5;
			}
			paint();
			return;
		}
		if (on.drag) {
			const { i, s, p: q } = on.drag;
			const l = [...list()];
			const r = s.p.map((v, j) => Math.round(v + p[j % 2] - q[j % 2]));
			l[i] = { ...s, p: r };
			put(l);
			replay();
		}
	};
	const up = e => {
		const had = ptr.delete(e.pointerId);
		if (!ptr.size) pinch = null;
		if (!had || pinch) return;
		const w = on?.wip;
		if (w) {
			on.wip = null;
			if (e.type === 'pointercancel') return paint();
			if (!w.k) w.p = thin(w.p);
			else w.p = w.p.map(Math.round);
			if (w.p.length === 4 && w.k && Math.hypot(w.p[0] - w.p[2], w.p[1] - w.p[3]) < 6) return paint();
			w.w = Math.round(w.w || 0);
			add(w);
		} else if (on?.drag) {
			on.drag = null;
			if (list() !== on.last) mark();
		}
	};
	cv.onpointerup = cv.onpointercancel = up;
	cv.onwheel = e => {
		e.preventDefault();
		const r = cv.getBoundingClientRect();
		const k0 = view.s;
		view.s = Math.min(9, Math.max(1, view.s * Math.exp(-e.deltaY * 0.0015)));
		const cx = e.clientX - r.left - r.width / 2;
		const cy = e.clientY - r.top - r.height / 2;
		const k = view.s / k0;
		view.x = cx - (cx - view.x) * k;
		view.y = cy - (cy - view.y) * k;
		if (view.s === 1) view.x = view.y = 0;
		paint();
	};
	// controls
	const parts = el('div', { class: 'dparts', role: 'group', 'aria-label': 'Part' });
	const sws = el('div', { class: 'dcols', role: 'group', 'aria-label': 'Colour' });
	const opt = el('div', { class: 'dopt' });
	const bar = el('div', { class: 'dtools', role: 'group', 'aria-label': 'Tool' });
	const undo = el('button', { class: 'ic', 'aria-label': 'Undo', onclick: () => step(-1) });
	const redo = el('button', { class: 'ic', 'aria-label': 'Redo', onclick: () => step(1) });
	undo.innerHTML = icon('undo');
	redo.innerHTML = icon('redo');
	const step = d => {
		const a = d < 0 ? on.undo : on.redo;
		const b = d < 0 ? on.redo : on.undo;
		if (!a.length) return;
		b.push(on.last);
		on.last = a.pop();
		put(on.last);
		on.sel = -1;
		replay();
		buttons();
		options();
	};
	const buttons = () => {
		undo.disabled = !on.undo.length;
		redo.disabled = !on.redo.length;
	};
	const ib = (k, t, fn, p) => {
		const b = el('button', { 'aria-label': t, title: t, onclick: fn });
		b.innerHTML = icon(k);
		if (p !== undefined) b.setAttribute('aria-pressed', !!p);
		return b;
	};
	function tools() {
		bar.replaceChildren(
			...TOOLS.map(([k, i, t]) =>
				ib(
					i,
					t,
					() => {
						T.tool = k;
						on.sel = -1;
						tools();
						options();
						paint();
					},
					T.tool === k,
				),
			),
			ib(
				'flip',
				'Mirror both halves',
				() => {
					T.mirror = !T.mirror;
					tools();
					paint();
				},
				T.mirror,
			),
			ib(
				'grid',
				'Guide lines',
				() => {
					T.grid = !T.grid;
					tools();
					paint();
				},
				T.grid,
			),
			ib('bin', 'Clear this part', () => {
				const l = list().filter(s => (s.s || 0) !== on.part);
				if (l.length === list().length) return;
				put(l);
				on.sel = -1;
				replay();
				mark();
				toast(on.names[on.part] + ' cleared. Undo brings it back.');
			}),
		);
	}
	const recolour = c => {
		T.c = c;
		const s = on.sel >= 0 && list()[on.sel];
		if (s) {
			const l = [...list()];
			l[on.sel] = { ...s, c };
			put(l);
			replay();
			mark();
		}
		swatches();
	};
	function swatches() {
		const L0 = [...new Set([...K.used(), ...K.PALETTE])];
		const pick = el('input', {
			type: 'color',
			value: T.c,
			'aria-label': 'Any colour',
			oninput: () => {
				T.c = pick.value;
				any.style.background = T.c;
			},
			onchange: () => recolour(pick.value),
		});
		const any = el('label', { class: 'dsw any1', style: 'background:' + T.c }, pick);
		sws.replaceChildren(
			any,
			...L0.map(c => {
				const b = el('button', {
					class: 'dsw',
					style: 'background:' + c,
					'aria-label': 'Colour ' + c,
					onclick: () => recolour(c),
				});
				b.setAttribute('aria-pressed', c === T.c);
				return b;
			}),
		);
	}
	function options() {
		const s = on.sel >= 0 ? list()[on.sel] : null;
		const row = [];
		const slide = (t, get, set, lo, hi, done) => {
			const i = el('input', {
				type: 'range',
				min: lo,
				max: hi,
				step: 1,
				value: get(),
				'aria-label': t,
				oninput: () => {
					set(+i.value);
					f();
				},
				onchange: () => done?.(),
			});
			const f = () => i.style.setProperty('--f', ((i.value - lo) / (hi - lo)) * 100 + '%');
			f();
			return el('label', { class: 'dsl' }, el('span', { textContent: t }), i);
		};
		if (T.tool === 'move') {
			if (!s) row.push(el('p', { class: 'note', textContent: 'Tap something you drew, then drag it.' }));
			else {
				const set = q => {
					const l = [...list()];
					l[on.sel] = { ...l[on.sel], ...q };
					put(l);
					replay();
				};
				const done = () => mark();
				if (s.k && s.p.length === 2)
					row.push(
						slide(
							'Size',
							() => s.w,
							v => set({ w: v }),
							40,
							1200,
							done,
						),
						slide(
							'Turn',
							() => s.r || 0,
							v => set({ r: v }),
							-180,
							180,
							done,
						),
					);
				row.push(
					ib('bin', 'Delete it', () => {
						put(list().filter((_, i) => i !== on.sel));
						on.sel = -1;
						replay();
						mark();
						options();
					}),
				);
			}
		} else if (T.tool === 'stamp') {
			row.push(
				el(
					'div',
					{ class: 'dshapes' },
					SHAPES.map(([k, t]) => {
						const c = el('canvas', { width: 80, height: 80 });
						c.getContext('2d').drawImage(stampPic({ k, c: '#f6f7fb', b: '#7a8098' }, 128), 0, 0, 80, 80);
						const b = el(
							'button',
							{
								'aria-label': t,
								onclick: () => {
									T.shape = k;
									options();
								},
							},
							c,
						);
						b.setAttribute('aria-pressed', T.shape === k);
						return b;
					}),
				),
			);
		} else if (T.tool === 'text') {
			const i = el('input', {
				type: 'text',
				maxLength: 14,
				value: T.words,
				'aria-label': 'Your words',
				oninput: () => {
					T.words = i.value;
				},
			});
			row.push(
				i,
				el(
					'div',
					{ class: 'dfonts' },
					Object.entries(FONTS).map(([k, f]) => {
						const b = el('button', {
							textContent: f[0],
							style: `font:${f[1]} 16px ${f[2]}`,
							onclick: () => {
								T.font = k;
								options();
							},
						});
						b.setAttribute('aria-pressed', T.font === k);
						return b;
					}),
				),
			);
		} else if (T.tool === 'fill')
			row.push(
				el('p', {
					class: 'note',
					textContent: 'Tap an area to fill it. On an empty part it fills the whole thing.',
				}),
			);
		else if (T.tool === 'pick')
			row.push(el('p', { class: 'note', textContent: 'Tap the board to take that colour.' }));
		else {
			row.push(
				slide(
					'Size',
					() => T.w,
					v => {
						T.w = v;
					},
					4,
					160,
				),
			);
			if (T.tool === 'box' || T.tool === 'oval') {
				const b = el('button', {
					class: 'dtog',
					textContent: T.solid ? 'Filled' : 'Outline',
					onclick: () => {
						T.solid = !T.solid;
						options();
					},
				});
				row.push(b);
			}
		}
		opt.replaceChildren(...row);
	}

	const spot = i => {
		on.spots ||= [];
		if (on.spots[i]) return on.spots[i];
		const c = document.createElement('canvas');
		c.width = c.height = 100;
		const g = c.getContext('2d', { willReadFrequently: true });
		if (on.back[i]) g.drawImage(on.back[i], 0, 0, 100, 100);
		const d = g.getImageData(0, 0, 100, 100).data;
		let a = 100;
		let b = 100;
		let x = -1;
		let y = -1;
		for (let q = 0; q < 10000; q++)
			if (d[q * 4 + 3] > 40) {
				const u = q % 100;
				const v = (q / 100) | 0;
				a = Math.min(a, u);
				x = Math.max(x, u);
				b = Math.min(b, v);
				y = Math.max(y, v);
			}
		return (on.spots[i] =
			x < 0
				? [500, 500, 1000, 1000]
				: [(a + x + 1) * 5, (b + y + 1) * 5, (x - a + 1) * 10, (y - b + 1) * 10]);
	};
	const home = () => {
		const r = cv.getBoundingClientRect();
		const [x, y, w, h] = spot(on.part);
		const m = Math.min(r.width, r.height) / 1000;
		view.lo = Math.min(4, Math.max(1, Math.min((r.width * 0.92) / w, (r.height * 0.92) / h) / m));
		view.s = view.lo;
		view.x = (500 - x) * m * view.s;
		view.y = (500 - y) * m * view.s;
	};
	function partTabs() {
		parts.replaceChildren(
			...on.names
				.map((t, i) =>
					on.has[i]
						? (() => {
								const b = el(
									'button',
									{ onclick: () => goto(i) },
									el('canvas', { width: 72, height: 72 }),
									el('span', { textContent: t }),
								);
								const g = b.firstChild.getContext('2d');
								if (on.back[i]) {
									const [x, y, w, h] = spot(i);
									const k = on.back[i].width / 1000;
									const z = Math.max(w, h) * 1.12;
									g.drawImage(on.back[i], (x - z / 2) * k, (y - z / 2) * k, z * k, z * k, 0, 0, 72, 72);
								}
								b.setAttribute('aria-pressed', i === on.part);
								return b;
							})()
						: null,
				)
				.filter(Boolean),
		);
		parts.hidden = on.has.filter(Boolean).length < 2;
	}
	function goto(i) {
		on.part = i;
		on.sel = -1;
		home();
		sideCanvas(list(), i, S, on.ink);
		dress();
		aim();
		partTabs();
		options();
		paint();
	}
	const close = keep => {
		const o = on;
		if (!o) return;
		on = null;
		clearTimeout(late);
		K.root.classList.remove('studio');
		box.hidden = true;
		for (const m of K.hero()?.meshes || [])
			if (m.userData.key === o.slot && m.material.userData.u) m.material.userData.u.uDec.value.x = 0;
		if (o.own) o.own.done(keep ? o.list : null);
		else K.done(o.slot, keep ? o.list : null, o.under > 0);
		o.tex?.dispose();
		for (const c of [o.ink, o.mask, o.live, ...(o.back || [])]) if (c?.getContext) c.width = c.height = 0;
	};
	const cancel = el('button', {
		textContent: 'Cancel',
		onclick: async () => {
			if (
				on?.undo.length &&
				!(await K.ask(
					'Throw this drawing away?',
					'What you drew since you opened the board will be gone.',
					'Throw away',
				))
			)
				return;
			close(false);
		},
	});
	const done = el('button', { class: 'hot', textContent: 'Done', onclick: () => close(true) });
	const eye = el('button', {
		class: 'ic',
		'aria-label': 'Light up the part being edited',
		onclick: () => {
			on.lit = !on.lit;
			eye.setAttribute('aria-pressed', on.lit);
			dress();
		},
	});
	eye.innerHTML = icon('eye');
	box.replaceChildren(
		el('div', { class: 'dhead' }, cancel, el('div', { class: 'dmid' }, undo, redo, eye), done),
		parts,
		sws,
		cv,
		opt,
		bar,
	);
	return {
		get on() {
			return !!on;
		},
		get part() {
			return on?.part;
		},
		dress,
		async open(slot, own) {
			const hero = K.hero();
			if (!hero || on) return;
			const c = slot === 'face' || own ? null : K.S.cfg[slot];
			if (slot === 'tail' && c && !c.d?.length) c.o.roll = 1;
			const under = c ? layers({ o: c.o, d: [] }, c.c[c.c.length - 1], c.c[2] || c.c[0]) : [];
			const start = [...under, ...(own ? own.list : slot === 'face' ? K.S.cfg.paint : c.d)];
			on = {
				slot,
				own,
				names: own ? [own.name] : slot === 'face' ? ['Face'] : PARTS[slot],
				part: 0,
				list: start,
				last: start,
				under: under.length,
				undo: [],
				redo: [],
				sel: -1,
				lit: true,
				back: [],
				has: [],
				ink: document.createElement('canvas'),
				A: slot === 'face' || own ? null : area(slot, hero.av.B.J, c),
				d: 1,
				k: 1,
				ox: 0,
				oy: 0,
			};
			eye.hidden = slot === 'face' || !!own;
			eye.setAttribute('aria-pressed', true);
			if (slot !== 'face' && !own) {
				on.live = document.createElement('canvas');
				on.live.width = on.live.height = L * 2;
				on.tex = tex(on.live);
				const g = on.live.getContext('2d');
				for (const p of [0, 1, 2, 3]) {
					sideCanvas(start, p, S, on.ink);
					g.drawImage(on.ink, (p % 2) * L, (p >> 1) * L, L, L);
				}
				on.tex.needsUpdate = true;
			}
			on.names.forEach((_, i) => {
				on.back[i] = template(i);
				on.has[i] = !!on.back[i];
			});
			const f = K.used()[0];
			if (f && T.c === '#ff4fa8') T.c = K.used()[2] || f;
			if (own?.pen) {
				T.c = own.pen;
				T.tool = 'pen';
			}
			/* a colour that shows on this piece */ K.root.classList.add('studio');
			box.hidden = false;
			buttons();
			tools();
			swatches();
			goto(Math.max(0, on.has.indexOf(true)));
			K.size();
			requestAnimationFrame(() => {
				K.size();
				if (on) home();
				paint();
			});
		},
		resize: () => on && paint(),
		close,
		step,
		get debug() {
			return on;
		},
		T,
		add: s => add(s),
		goto,
	};
}
