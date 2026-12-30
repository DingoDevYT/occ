// Strips by hand: draw a line over the figure or tap a ring, then pull its points. What a strip is and how it lies is in z/strips.js
import {
	KINDS,
	ROWS,
	ENDS,
	MAXSTRIPS,
	Near,
	thin,
	ringAt,
	hangs,
	cleanStrips,
	wearStrips,
	prime,
} from '../z/strips.js';
import { Still } from '../z/placed.js';
import { openUp, OPENS } from '../z/openup.js';
import { of } from './catalog.js';
import { icon } from './icons.js';
import { workPose } from './workpose.js';
import { makeLens } from './lens.js';
import { makeRoom } from './room.js';
import { makeHints, faceBox } from './hints.js';
import * as THREE from 'three';

const { sin, cos, PI, round, sqrt } = Math;
const TAU = PI * 2;
function picture(k, c, row) {
	const v = document.createElement('canvas');
	v.width = v.height = 144;
	v.className = 'pic';
	const g = v.getContext('2d');
	const at = t => [14 + 116 * t, 82 - 34 * sin(PI * (0.12 + 0.76 * t)) + 12];
	const way = t => {
		const [a, b] = at(t - 0.01);
		const [d, e] = at(t + 0.01);
		const l = Math.hypot(d - a, e - b);
		return [(d - a) / l, (e - b) / l];
	};
	const off = (t, d) => {
		const [x, y] = at(t);
		const [u, w] = way(t);
		return [x - w * d, y + u * d];
	};
	const line = (w, col, d = 0) => {
		g.strokeStyle = col;
		g.lineWidth = w;
		g.beginPath();
		for (let i = 0; i <= 40; i++) g.lineTo(...off(i / 40, d));
		g.stroke();
	};
	const dot = (x, y, r, col) => {
		g.fillStyle = col;
		g.beginPath();
		g.arc(x, y, r, 0, TAU);
		g.fill();
	};
	g.lineCap = g.lineJoin = 'round';
	const [A, B, M] = c;
	if (row) {
		line(5, '#8a90a4');
		for (let i = 0; i < 6; i++) {
			const t = (i + 0.5) / 6;
			const [x, y] = off(t, -4);
			const [u, w] = way(t);
			const up = (a, b) => [x + u * a + w * b, y + w * a - u * b];
			const poly = (...p) => {
				g.fillStyle = M;
				g.beginPath();
				p.forEach(q => g.lineTo(...up(...q)));
				g.closePath();
				g.fill();
			};
			if (row === 'spike') poly([-6, 0], [6, 0], [0, 30]);
			else if (row === 'tooth') poly([-7, 0], [7, 0], [9, 12], [10, 26], [1, 15]);
			else if (row === 'drop') {
				poly([-6, 14], [6, 14], [0, 0]);
				dot(...up(0, 17), 7, M);
			} else if (row === 'cross') {
				g.strokeStyle = M;
				g.lineWidth = 6;
				for (const p of [
					[
						[0, 0],
						[0, 24],
					],
					[
						[-7, 16],
						[7, 16],
					],
				]) {
					g.beginPath();
					p.forEach(q => g.lineTo(...up(...q)));
					g.stroke();
				}
			} else if (row === 'ring') {
				g.strokeStyle = M;
				g.lineWidth = 4;
				g.beginPath();
				g.arc(...up(0, 9), 7, 0, TAU);
				g.stroke();
			} else {
				dot(...up(0, 7), 8, M);
				if (row === 'button')
					for (const [a, b] of [
						[-2.6, 4.4],
						[2.6, 4.4],
						[-2.6, 9.6],
						[2.6, 9.6],
					])
						dot(...up(a, b), 1.5, '#5b6070');
				else if (row === 'stud') dot(...up(-2, 9), 3, '#ffffff');
			}
		}
		return v;
	}
	if (
		/^(strap|band|ribbon|cord)$/.test(k) &&
		[1, 3, 5].reduce((n, i) => n + parseInt(String(c[0]).slice(i, i + 2), 16), 0) < 200
	)
		line({ strap: 33, band: 47, ribbon: 25, cord: 20 }[k], '#6a7290');
	if (k === 'strap') {
		line(26, B);
		line(17, A);
		g.strokeStyle = M;
		g.lineWidth = 4;
		const [x, y] = at(0.5);
		g.strokeRect(x - 9, y - 17, 18, 34);
	} else if (k === 'band') line(40, A);
	else if (k === 'ribbon') {
		line(18, A);
		line(4, '#ffffff66', -3);
	} else if (k === 'cord') {
		line(13, A);
		g.strokeStyle = B;
		g.lineWidth = 3;
		for (let i = 1; i < 15; i++) {
			const t = i / 15;
			g.beginPath();
			g.moveTo(...off(t - 0.02, -6));
			g.lineTo(...off(t + 0.02, 6));
			g.stroke();
		}
	} else if (k === 'chain')
		for (let i = 0; i < 9; i++) {
			const t = (i + 0.5) / 9;
			const [x, y] = at(t);
			const [u, w] = way(t);
			g.strokeStyle = i % 2 ? B : A;
			g.lineWidth = i % 2 ? 6 : 4;
			g.beginPath();
			if (i % 2) {
				g.moveTo(x - u * 6, y - w * 6);
				g.lineTo(x + u * 6, y + w * 6);
			} else g.ellipse(x, y, 11, 7, Math.atan2(w, u), 0, TAU);
			g.stroke();
		}
	else if (k === 'lace') {
		line(12, A, -8);
		g.lineWidth = 3;
		for (let i = 0; i < 9; i++)
			for (const [r, col] of [
				[9, A],
				[4.5, B],
			]) {
				const [x, y] = off((i + 0.5) / 9, -1);
				g.strokeStyle = col;
				g.beginPath();
				g.arc(x, y, r, 0, PI);
				g.stroke();
			}
	} else if (k === 'ruffle' || k === 'pleats') {
		const n = k === 'ruffle' ? 9 : 7;
		const wide = 34;
		for (let i = 0; i < n; i++) {
			const a = i / n;
			const b = (i + 1) / n;
			g.fillStyle = i % 2 ? B : A;
			g.beginPath();
			g.moveTo(...off(a, -16));
			g.lineTo(...off(b, -16));
			if (k === 'ruffle') {
				const p = off(b, wide - 16);
				const q = off(a, wide - 16);
				const m = off((a + b) / 2, wide - 4);
				g.lineTo(...p);
				g.quadraticCurveTo(...m, ...q);
			} else {
				g.lineTo(...off(b, wide - 10));
				g.lineTo(...off(a, wide - 16));
			}
			g.closePath();
			g.fill();
		}
	} else for (let i = 0; i < 7; i++) dot(...at((i + 0.5) / 7), 6, M);
	return v;
}

export function striping(K, PN) {
	const { el, $, S, edit, commit, show, toast, view } = K;
	const stage = $('stage');
	const cvs = $('view');
	const clip = (v, a, b) => Math.min(b, Math.max(a, v));
	let sel = -1;
	let side = 1;
	let mode = '';
	let G = null;
	let still = null;
	let quiet = false;
	let was = false;
	const P = new Map();
	const L = () => S.cfg.strips || [];
	const one = () => L()[sel];
	const put = l => {
		if (l.length) S.cfg.strips = l;
		else delete S.cfg.strips;
	};
	const on = () => PN.cur?.id === 'strips' && K.free();
	const redraw = () => PN.draw(true);
	const live = () => {
		const h = K.hero();
		if (h) wearStrips(h, L(), 1);
	};
	const done = () => {
		show();
		commit();
	};
	const near = () => {
		const h = K.hero();
		return h && (h.strips ? (h.strips.near ||= new Near(h)) : (h.lines ||= new Near(h)));
	};
	// one change to the strip in hand. A value of undefined takes the setting away
	const change = o =>
		put(
			L().map((q, i) => {
				if (i !== sel) return q;
				const r = { ...q, ...o };
				for (const k in r) if (r[k] === undefined) delete r[k];
				return cleanStrips([r])[0] || q;
			}),
		);
	const full = () => toast('That is all ' + MAXSTRIPS + ' strips. Delete one to add another.');
	// every line starts as a strap; the pictures below turn it into something else
	const start = p => ({ k: 'strap', p, w: KINDS.strap.w, t: KINDS.strap.t, a: 0, c: [...KINDS.strap.c] });
	function add(q) {
		const r = cleanStrips([q])[0];
		if (!r) return toast('Draw a longer line on the character.');
		edit(c => {
			c.strips = [...(c.strips || []), r];
		});
		sel = L().length - 1;
		side = 1;
		mode = '';
		tools();
		redraw();
	}
	function choose(i, s = 1) {
		sel = i;
		side = s;
		mode = '';
		tools();
		redraw();
	}
	// the line stays, what it is changes: its own colours only if they were never touched
	function become(k) {
		const q = one();
		const was = KINDS[q.k];
		const now = KINDS[k];
		const r = { ...q, k, w: now.w, t: now.t, c: q.c.every((c, i) => c === was.c[i]) ? [...now.c] : q.c };
		for (const n of ['b', 'l', 'f', 'g', 'a']) delete r[n];
		if (now.side) r.f = 50;
		if (k === 'bare' && !r.r) r.r = { k: 'stud', s: 120, g: 120, d: 0, m: 0, c: '#d4d8e4' };
		const n = cleanStrips([r])[0];
		const z = now.side ? hangs(near(), n) : n;
		edit(() => put(L().map((v, i) => (i === sel ? z : v))));
		tools();
		redraw();
	}

	// on the stage
	const box = el('div', { id: 'sbtns', role: 'group', 'aria-label': 'This strip' });
	const dots = el('div', { id: 'sdots' });
	const hint = el('p', { id: 'shint', role: 'status' });
	const wrap = el('div', { id: 'strips', hidden: true }, dots, box, hint);
	stage.append(wrap);
	const btn = (k, t, fn, lit) => {
		const b = el('button', { 'aria-label': t, onclick: fn });
		b.innerHTML = icon(k);
		b.append(el('span', { textContent: t }));
		if (lit) b.setAttribute('aria-pressed', lit());
		return b;
	};
	const flip =
		(k, v = 1) =>
		() => {
			edit(() => change({ [k]: one()[k] ? undefined : v }));
			if (k === 'm') side = 1;
			tools();
			redraw();
		};
	function copy() {
		if (L().length >= MAXSTRIPS) return full();
		const q = JSON.parse(JSON.stringify(one()));
		delete q.n;
		q.p = q.p.map(a => [a[0], a[1] - 300, ...a.slice(2)]);
		edit(c => {
			c.strips = [...c.strips, q];
		});
		choose(L().length - 1);
	}
	// taking a strip away also frees the ends that sat on it
	function remove() {
		const n = one().n;
		const name = KINDS[one().k].n;
		edit(() =>
			put(
				L()
					.filter((_, i) => i !== sel)
					.map(q => {
						if (!n || !q.j) return q;
						const j = q.j.map(e => (e && e[0] === n ? 0 : e));
						const r = { ...q, j };
						if (!j[0] && !j[1]) delete r.j;
						return r;
					}),
			),
		);
		sel = -1;
		tools();
		redraw();
		toast(name + ' deleted. Undo brings it back.');
	}
	// One end of the strip in hand is hung on another strip
	function join(to) {
		const h = K.hero();
		const pts = h.strips.seen(sel, K.cam(), side);
		const r = cvs.getBoundingClientRect();
		const k = r.width / r.height;
		const d = p => (p ? Math.hypot((p.x - to.x) * k, p.y - to.y) : 9);
		const end = d(pts?.[0]) <= d(pts?.[pts.length - 1]) ? 0 : 1;
		edit(() => {
			const l = L().map(q => ({ ...q }));
			const a = l[sel];
			const b = l[to.i];
			b.n ||= 1 + Math.max(0, ...l.map(q => q.n || 0));
			const j = [...(a.j || [0, 0])];
			j[end] = [b.n, round(to.at * 1000)];
			a.j = j;
			if (a.e?.[end]) {
				a.e = [...a.e];
				a.e[end] = 0;
				if (!a.e[0] && !a.e[1]) delete a.e;
			}
			l.splice(sel, 1);
			const at = l.indexOf(b);
			l.splice(Math.max(sel, at + 1), 0, a);
			sel = l.indexOf(a);
			put(l);
		});
		mode = '';
		tools();
		redraw();
		toast('Joined. Pull the end away to free it again.');
	}
	// help on the first visit
	const tips = (K.tips ||= makeHints(stage));
	const free = () => faceBox(K.hero(), K.cam(), stage, THREE);
	const NS = 'http://www.w3.org/2000/svg';
	const ghost = document.createElementNS(NS, 'svg');
	const gline = document.createElementNS(NS, 'path');
	const gsay = el('span', { id: 'sghost', textContent: 'Draw here', hidden: true });
	const gcss = el('style', {
		textContent:
			'#sghostline{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}#sghostline path{fill:none;stroke:#fff;stroke-width:5;stroke-linecap:round;stroke-dasharray:1 12;filter:drop-shadow(0 0 2px #101116)}#sghost{position:absolute;left:0;top:0;padding:7px 11px;border-radius:6px;background:#101116;color:#fff;font-weight:700;font-size:14px;line-height:1.2;pointer-events:none;width:max-content}#sghost[hidden]{display:none}',
	});
	ghost.id = 'sghostline';
	ghost.setAttribute('aria-hidden', 'true');
	ghost.append(gline);
	document.head.append(gcss);
	stage.append(ghost, gsay);
	ghost.style.display = 'none';
	function guide() {
		const B = K.hero()?.av.bones;
		const v = mode === 'draw' && !G && B && !tips.knows('strips draw');
		ghost.style.display = v ? '' : 'none';
		gsay.hidden = !v;
		if (!v) return;
		const w = stage.clientWidth;
		const H = stage.clientHeight;
		const at = n => {
			const p = new THREE.Vector3().setFromMatrixPosition(B[n].matrixWorld).project(K.cam());
			return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * H];
		};
		const c = at('J_Bip_C_Neck');
		const a = at('J_Bip_L_UpperArm');
		const b = at('J_Bip_R_UpperLeg');
		const h = at('J_Bip_C_Hips');
		const p = [c[0] + (a[0] - c[0]) * 0.62, a[1] + (h[1] - a[1]) * 0.12];
		const q = [h[0] + (b[0] - h[0]) * 0.9, a[1] + (h[1] - a[1]) * 0.74];
		const m = [(p[0] + q[0]) / 2 + (p[1] - q[1]) * 0.1, (p[1] + q[1]) / 2 - (p[0] - q[0]) * 0.1];
		gline.setAttribute(
			'd',
			`M${p[0].toFixed(1)} ${p[1].toFixed(1)}Q${m[0].toFixed(1)} ${m[1].toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`,
		);
		const right = p[0] > q[0];
		gsay.style.translate = `${clip(right ? p[0] + 20 : p[0] - 20 - gsay.offsetWidth, 6, w - gsay.offsetWidth - 6).toFixed(0)}px ${(p[1] - 14).toFixed(0)}px`;
	}
	// the visible point nearest to the middle of the strip in hand
	const midDot = () => {
		const l = [...dots.children];
		const c = (l.length - 1) / 2;
		const seen = l.filter(b => !b.hidden);
		const mid = seen.filter(b => l.indexOf(b) && l.indexOf(b) < l.length - 1);
		return (
			(mid.length ? mid : seen).sort((a, b) => Math.abs(l.indexOf(a) - c) - Math.abs(l.indexOf(b) - c))[0] ||
			null
		);
	};
	// while something is drawn or pulled the figure stands still
	const calm = () => {
		const v = on() && (!!mode || !!one());
		document.documentElement.classList.toggle('stripping', v);
		if (v && !was) view.gz = K.room?.open || innerHeight > innerWidth ? 0.74 : 0.58;
		was = v;
		if (v !== !!quiet) {
			quiet = v;
			const room = (K.room ||= makeRoom({ view, size: () => K.size() }));
			v ? workPose.on('strips') : workPose.off('strips');
			v ? room.on('strips') : room.off('strips');
		}
	};
	function tools() {
		const q = one();
		const v = on();
		wrap.hidden = !v;
		calm();
		if (!v || !q) {
			if (tips.on) tips.stop();
		}
		if (!v) {
			G = null;
			view.finger = 0;
			cvs.classList.remove('drawing');
			return;
		}
		hint.textContent =
			mode === 'draw'
				? 'Draw a line on the character with one finger.'
				: mode === 'ring'
					? 'Tap where the ring goes: head, neck, waist, wrist or leg.'
					: mode === 'join'
						? 'Tap the strip it should hang on.'
						: '';
		hint.hidden = !hint.textContent;
		cvs.classList.toggle('drawing', !!mode);
		box.hidden = !q || !!mode;
		box.style.translate = `0 ${view.box?.t || 0}px`;
		if (q)
			box.replaceChildren(
				btn('flip', 'Mirror', flip('m'), () => !!q.m),
				btn('copy', 'Copy', copy),
				btn('front', q.u ? 'Under' : 'On top', flip('u'), () => !q.u),
				...(KINDS[q.k].side ? [btn('spin', 'Turn over', flip('g'), () => !!q.g)] : []),
				btn(
					'palette',
					'Colour',
					() => PN.colour(),
					() => PN.mode === 'colour',
				),
				btn('bin', 'Delete', remove),
				btn('check', 'Done', () => choose(-1)),
			);
		dots.replaceChildren(
			...(q && !mode
				? q.p.map((_, i) => {
						const b = el('button', { class: 'sdot', 'aria-label': 'Point ' + (i + 1) + ' of ' + q.p.length });
						tips.name(b, !q.o && (i === 0 || i === q.p.length - 1) ? 'End' : 'Point', free);
						b.onpointerdown = e => grab(e, i, b);
						b.onpointermove = pull;
						b.onpointerup = b.onpointercancel = drop;
						return b;
					})
				: []),
		);
	}
	// The points follow the figure
	function handles() {
		guide();
		const v = on();
		if (wrap.hidden === v) tools();
		if (!v || !one() || mode) return;
		const pts = K.hero()?.strips?.seen(sel, K.cam(), side);
		const w = stage.clientWidth;
		const H = stage.clientHeight;
		const taken = [];
		const ring = !!one().o;
		if (pts && !ring)
			for (const i of [0, pts.length - 1])
				if (pts[i]) taken.push([((pts[i].x + 1) / 2) * w, ((1 - pts[i].y) / 2) * H]);
		[...dots.children].forEach((b, i) => {
			const p = pts?.[i];
			b.hidden = !p;
			if (!p) return;
			const x = ((p.x + 1) / 2) * w;
			const y = ((1 - p.y) / 2) * H;
			const end = !ring && (i === 0 || i === pts.length - 1);
			b.hidden = !end && G?.i !== i && taken.some(q => Math.hypot(q[0] - x, q[1] - y) < 42);
			if (b.hidden) return;
			if (!p.back) taken.push([x, y]);
			b.classList.toggle('far', p.back && G?.i !== i);
			b.style.translate = `${(x - 22).toFixed(1)}px ${(y - 22).toFixed(1)}px`;
		});
	}
	// a round picture above the finger shows what is under it
	const glass = makeLens(stage, cvs);
	function lens() {
		const g = G && G.touch && G.at;
		if (g) {
			glass.at(g[0], g[1]);
			glass.draw();
		} else glass.off();
	}

	// fingers and mouse
	const ndc = (x, y) => {
		const r = cvs.getBoundingClientRect();
		return [((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2];
	};
	const under = (x, y) => {
		const h = K.hero();
		if (!h) return null;
		if (!still || still.hero !== h) still = new Still(h, K.cam());
		else if (still.stale) still.lay();
		const s = still.at(...ndc(x, y));
		return s && near().from(s);
	};
	const saved = s => {
		const a = near().note(s);
		return side < 0 ? [-a[0], a[1], a[2], -a[3], a[4], a[5], a[6]] : a;
	};
	const ready = () => {
		const h = K.hero();
		const n = near();
		if (!h || !n || !mode) return;
		n.grid(0);
		wearStrips(h, L(), 1);
		prime(h);
	};
	function pinch() {
		const was = G?.kind === 'point' ? G.was : JSON.stringify(L());
		if (G?.kind === 'point') {
			put(JSON.parse(was));
			live();
		}
		const [d, a] = span();
		G = { kind: 'pinch', d, a, w: one().w, up: one().a, was };
		view.finger = 1;
		K.room?.drawing(true);
	}
	function two() {
		const [d, a] = span();
		const t = ((a - G.a + 540) % 360) - 180;
		change({ w: round((G.w * d) / G.d), a: round(clip(G.up + (Math.abs(t) > 6 ? t : 0), -90, 90)) });
		live();
	}
	function rest() {
		if (P.size) return;
		const was = G.was;
		G = still = null;
		view.finger = 0;
		K.room?.drawing(false);
		if (JSON.stringify(L()) !== was) {
			done();
			redraw();
		}
	}
	function grab(e, i, b) {
		e.stopPropagation();
		e.preventDefault();
		P.set(e.pointerId, [e.clientX, e.clientY]);
		b.setPointerCapture(e.pointerId);
		if (P.size === 2) {
			pinch();
			return;
		}
		if (G) return;
		still = null;
		view.finger = 1;
		K.room?.drawing(true);
		const r = b.getBoundingClientRect();
		G = {
			kind: 'point',
			i,
			touch: e.pointerType === 'touch',
			dx: r.left + 22 - e.clientX,
			dy: r.top + 22 - e.clientY,
			was: JSON.stringify(L()),
		};
	}
	function pull(e) {
		if (P.has(e.pointerId)) P.set(e.pointerId, [e.clientX, e.clientY]);
		if (G?.kind === 'pinch' && P.size > 1) {
			two();
			return;
		}
		if (G?.kind !== 'point') return;
		const x = e.clientX + G.dx;
		const y = e.clientY + G.dy;
		const s = under(x, y);
		G.at = [x, y];
		if (!s) return;
		const a = saved(s);
		const q1 = one();
		const tip = G.i === 0 ? 0 : G.i === q1.p.length - 1 ? 1 : -1;
		const j = q1.j && tip >= 0 && q1.j[tip] ? q1.j.map((v, k) => (k === tip ? 0 : v)) : q1.j;
		change({ p: q1.p.map((q, i) => (i === G.i ? a : q)), j: j && (j[0] || j[1]) ? j : undefined });
		live();
	}
	function drop(e) {
		P.delete(e.pointerId);
		if (G?.kind === 'pinch') {
			rest();
			return;
		}
		view.finger = 0;
		K.room?.drawing(false);
		if (G?.kind !== 'point') return;
		const was = G.was;
		G = still = null;
		if (JSON.stringify(L()) !== was) {
			tips.done('strips');
			done();
		}
	}
	const span = () => {
		const [a, b] = [...P.values()];
		return [Math.hypot(a[0] - b[0], a[1] - b[1]), (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / PI];
	};
	// true: the touch belongs to the tool, the figure does not turn with it
	function down(e) {
		if (!on()) return false;
		P.set(e.pointerId, [e.clientX, e.clientY]);
		if (mode === 'draw') {
			if (P.size > 1) {
				G = null;
				view.finger = 0;
				K.room?.drawing(false);
				live();
				return false;
			}
			still = null;
			/* as it stands at this moment */ view.finger = 1;
			K.room?.drawing(true);
			G = { kind: 'line', touch: e.pointerType === 'touch', S: [] };
			trace(e);
			return true;
		}
		if (P.size === 2 && one() && !mode) {
			pinch();
			return true;
		}
		return false;
	}
	function trace(e) {
		const to = [e.clientX, e.clientY];
		const from = G.at || to;
		const m = Math.min(60, Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 3)));
		const had = G.S.length;
		G.at = to;
		for (let i = 1; i <= m; i++) {
			const s = under(from[0] + ((to[0] - from[0]) * i) / m, from[1] + ((to[1] - from[1]) * i) / m);
			const l = G.S[G.S.length - 1];
			if (!s || (l && Math.hypot(s.o[0] - l.o[0], s.o[1] - l.o[1], s.o[2] - l.o[2]) < 0.004)) continue;
			const W = K.hero().strips;
			const c = K.cam().position;
			if (W) {
				const w = W.world(s.o, W.near.joints(s));
				s.w = w;
				s.deep = Math.hypot(w[0] - c.x, w[1] - c.y, w[2] - c.z);
			}
			G.S.push(s);
		}
		if (G.S.length > had && G.S.length > 3) {
			const p = thin(near(), G.S);
			const q = p.length > 1 && cleanStrips([start(p)])[0];
			if (q) wearStrips(K.hero(), [...L(), q], 1);
		}
	}
	function move(e) {
		if (P.has(e.pointerId)) P.set(e.pointerId, [e.clientX, e.clientY]);
		if (G?.kind === 'line') {
			trace(e);
			return true;
		}
		if (G?.kind === 'pinch' && P.size > 1) {
			two();
			return true;
		}
		return !!G;
	}
	function up(e) {
		P.delete(e.pointerId);
		if (!P.size) {
			view.finger = 0;
			K.room?.drawing(false);
		}
		if (!G) return false;
		const g = G;
		if (g.kind === 'line') {
			G = still = null;
			const p = g.S.length > 3 ? thin(near(), g.S) : [];
			if (p.length < 2) {
				live();
				toast('Draw a longer line on the character.');
				return true;
			}
			add(start(p));
			tips.done('strips draw');
			tips.drag('strips', midDot, free);
			return true;
		}
		if (g.kind === 'pinch') rest();
		return true;
	}
	function tap(x, y) {
		still = null;
		const h = K.hero();
		if (on() && mode === 'ring') {
			still = null;
			const s = under(x, y);
			const p = s && ringAt(near(), s);
			if (!p) {
				toast('No ring fits there. Try the middle of an arm, a leg or the waist.');
				return true;
			}
			add({ ...start(p), o: 1 });
			return true;
		}
		if (on() && mode === 'join' && one()) {
			const r = cvs.getBoundingClientRect();
			const [X, Y] = ndc(x, y);
			const t = h.strips.pick(X, Y, (34 / r.height) * 2, K.cam(), r.width / r.height, -1, sel);
			if (!t) {
				toast('No other strip there. Tap right on it.');
				return true;
			}
			join({ ...t, x: X, y: Y });
			return true;
		}
		const r = cvs.getBoundingClientRect();
		const q = h?.strips?.pick(
			...ndc(x, y),
			((on() ? 26 : 9) / r.height) * 2,
			K.cam(),
			r.width / r.height,
			sel,
		);
		if (q && K.free()) {
			if (!on()) PN.open('gear', 'strips');
			choose(q.i, q.side);
			return true;
		}
		if (on() && one()) {
			choose(-1);
			return true;
		}
		return false;
	}
	function key(e) {
		if (!on()) return false;
		if (e.code === 'Escape' && (mode || one())) {
			G = null;
			live();
			choose(-1);
			return true;
		}
		if (one() && (e.code === 'Delete' || e.code === 'Backspace')) {
			remove();
			return true;
		}
		return false;
	}

	// the page in the panel "Open it up": what is worn and can be shown by strips
	const worn = () =>
		Object.keys(OPENS).filter(id => OPENS[id].test(S.cfg[id]?.s || 'none') && of(id)?.styles[S.cfg[id].s]);
	function open(id) {
		const h = K.hero();
		const n = near();
		const d = S.cfg[id];
		const name = of(id).styles[d.s][0];
		if (!h || !n) return;
		let l = null;
		try {
			l = cleanStrips(openUp(h, n, id, d.c, d.s) || []);
		} catch (e) {
			console.warn('open up ' + id, e);
		}
		if (!l?.length) return toast(name + ': stays as it is, something on it cannot be a strip yet.');
		if (L().length + l.length > MAXSTRIPS)
			return toast('That needs ' + l.length + ' strips. Delete some first, ' + MAXSTRIPS + ' is the most.');
		const at = L().length;
		edit(c => {
			c.strips = [...(c.strips || []), ...l];
			c[id].s = 'none';
		});
		sel = at;
		side = 1;
		mode = '';
		tools();
		redraw();
		toast(name + ': now ' + (l.length > 1 ? l.length + ' strips' : 'a strip') + ' that you can change.');
	}
	function page(T) {
		if (!one()) sel = -1;
		tools();
		const q = one();
		const go = m => () => {
			if (L().length >= MAXSTRIPS) return full();
			mode = mode === m ? '' : m;
			sel = -1;
			G = null;
			tools();
			redraw();
			if (mode) setTimeout(ready, 60);
		};
		const big = (m, t, ic) => {
			const b = el('button', { class: 'sbig', onclick: go(m) });
			b.innerHTML = icon(ic);
			b.append(el('span', { textContent: t }));
			b.setAttribute('aria-pressed', mode === m);
			return b;
		};
		const chip = (t, lit, fn) => {
			const b = el('button', { textContent: t, onclick: fn });
			b.setAttribute('aria-pressed', lit);
			return b;
		};
		const top = el(
			'div',
			{ class: 'stwo' },
			big('draw', 'Draw a line', 'pen'),
			big('ring', 'Tap a ring', 'spin'),
		);
		if (!q)
			return T.page(
				...(K.room?.open ? [K.room.grip()] : []),
				top,
				...(L().length
					? [
							T.h3('On the character, ' + L().length + ' of ' + MAXSTRIPS),
							el(
								'div',
								{ class: 'tiles' },
								L().map((v, i) =>
									PN.tile(
										i,
										KINDS[v.k].n,
										false,
										() => choose(i),
										picture(v.k, v.c, v.k === 'bare' ? v.r?.k : ''),
									),
								),
							),
						]
					: [T.note('Draw on the character, or tap a place for a ring. Then pick what your line becomes.')]),
				...(worn().length
					? [
							T.h3('Open up what you wear'),
							el(
								'div',
								{ class: 'ftags wrap' },
								worn().map(id => chip(of(id).styles[S.cfg[id].s][0], false, () => open(id))),
							),
						]
					: []),
			);
		const K1 = KINDS[q.k];
		const [w0, w1] = K1.lim;
		const num = (n, get, set, z = 0, lo = -1) => T.range(n, get, set, z, lo, live);
		const rs = o => change({ r: { ...one().r, ...o } });
		const flat = /^(strap|band|ribbon)$/.test(q.k);
		const stands = !/^(cord|chain|bare)$/.test(q.k);
		const sl = [
			num(
				'Width',
				() => sqrt((one().w - w0) / (w1 - w0)),
				v => change({ w: round(w0 + v * v * (w1 - w0)) }),
				0,
				0,
			),
			...(stands
				? [
						num(
							'Stands out',
							() => one().a / 90,
							v => change({ a: round(v * 90) }),
						),
					]
				: []),
			...(q.k === 'cord' && q.b !== undefined
				? [
						num(
							'Where the knot is',
							() => one().b / 100,
							v => change({ b: round(v * 100) }),
							0.5,
							0,
						),
						num(
							'Size of the knot',
							() => ((one().z ?? 100) - 100) / 60,
							v => change({ z: round(100 + v * 60) }),
						),
					]
				: []),
			...(flat && q.b !== undefined
				? [
						num(
							'Buckle size',
							() => ((one().z ?? 100) - 100) / 60,
							v => change({ z: round(100 + v * 60) }),
						),
					]
				: []),
			num(
				'Sags or pulled tight',
				() => (one().s ?? 0) / 100,
				v => change({ s: round(v * 100) }),
			),
			...(flat
				? [
						num(
							'Thickness',
							() => one().t / 150,
							v => change({ t: round(v * 150) }),
							0,
							0,
						),
					]
				: []),
			...(/^(ruffle|pleats)$/.test(q.k)
				? [
						num(
							'Folds',
							() => (one().f ?? 50) / 100,
							v => change({ f: round(v * 100) }),
							0.5,
							0,
						),
					]
				: []),
			...(q.o
				? []
				: [0, 1].map(i =>
						num(
							i ? 'Loose end, right' : 'Loose end, left',
							() => (one().e?.[i] || 0) / 6000,
							v => {
								const e = [...(one().e || [0, 0])];
								e[i] = round(v * 6000);
								change({ e });
							},
							0,
							0,
						),
					)),
		];
		const hs = o => {
			const h = { n: 1, d: 200, g: 0, ...one().h, ...o };
			change({ h: h.n > 1 ? h : undefined });
		};
		const times = [
			T.h3('Repeat in steps'),
			el(
				'div',
				{ class: 'ftags wrap' },
				[1, 2, 3, 4, 5, 6, 8].map(n =>
					chip(n > 1 ? n + ' times' : 'Once', (q.h?.n || 1) === n, () => {
						edit(() => hs({ n }));
						redraw();
					}),
				),
			),
		];
		if (q.h)
			times.push(
				T.fine([
					num(
						'Distance',
						() => (one().h?.d || 200) / 1500,
						v => hs({ d: round(v * 1500) || 20 }),
					),
					num(
						'Wider each time',
						() => (one().h?.g || 0) / 60,
						v => hs({ g: round(v < 0 ? v * 30 : v * 60) }),
					),
				]),
			);
		const lined = q.r
			? [1, 2, 3].map(n =>
					chip(n > 1 ? n + ' lines' : '1 line', (q.r.l || 1) === n, () => {
						edit(() => rs({ l: n > 1 ? n : undefined }));
						redraw();
					}),
				)
			: [];
		const more = [
			...(!q.o && L().length > 1
				? [
						chip('Join to', mode === 'join', () => {
							mode = mode === 'join' ? '' : 'join';
							tools();
							redraw();
						}),
					]
				: []),
			...(q.k === 'cord'
				? [
						chip('Knot in it', q.b !== undefined, () => {
							edit(() => change({ b: one().b === undefined ? 50 : undefined }));
							redraw();
						}),
					]
				: []),
			...(flat
				? [
						chip('Buckle', q.b !== undefined, () => {
							edit(() => change({ b: one().b === undefined ? 50 : undefined }));
							redraw();
						}),
					]
				: []),
			...(q.k === 'ruffle'
				? [1, 2, 3].map(n =>
						chip(n > 1 ? n + ' rows' : '1 row', (q.l || 1) === n, () => {
							edit(() => change({ l: n > 1 ? n : undefined }));
							redraw();
						}),
					)
				: []),
		];
		const xs = q.x || [0, 0];
		const put2 = x => {
			edit(() => change({ x: x[0] || x[1] ? x : undefined }));
			redraw();
		};
		const kindX = xs[0] || xs[1] || '';
		const both = !!(xs[0] && xs[1]);
		const ends =
			q.o || KINDS[q.k].side || q.k === 'bare'
				? []
				: [
						T.h3('Ends'),
						el(
							'div',
							{ class: 'ftags wrap' },
							chip('Plain', !kindX, () => put2([0, 0])),
							...Object.entries(ENDS).map(([k, n]) =>
								chip(n, kindX === k, () =>
									put2(xs[0] && !xs[1] ? [k, 0] : !xs[0] && xs[1] ? [0, k] : [k, k]),
								),
							),
						),
						...(kindX
							? [
									el(
										'div',
										{ class: 'ftags wrap' },
										chip('Both ends', both, () => put2([kindX, kindX])),
										chip('Only the first', !!xs[0] && !xs[1], () => put2([kindX, 0])),
										chip('Only the last', !xs[0] && !!xs[1], () => put2([0, kindX])),
									),
								]
							: []),
					];
		const rows = el(
			'div',
			{ class: 'tiles six' },
			PN.tile(
				'none',
				'None',
				!q.r,
				() => {
					edit(() => change({ r: undefined }));
					redraw();
				},
				el('canvas', { width: 144, height: 144, class: 'pic' }),
			),
			...Object.entries(ROWS).map(([k, n]) =>
				PN.tile(
					k,
					n,
					q.r?.k === k,
					() => {
						edit(() => change({ r: { s: 120, g: 120, d: 0, m: 0, c: '#d4d8e4', ...one().r, k } }));
						redraw();
					},
					picture('', [q.c[0], q.c[1], q.r?.c || '#d4d8e4'], k),
				),
			),
			...(S.cfg.parts || []).map((p, i) =>
				PN.tile(
					'own' + i,
					p.n,
					q.r?.k === 'own' && q.r.i === i,
					() => {
						edit(() => change({ r: { s: 300, g: 150, d: 0, m: 0, c: '#d4d8e4', ...one().r, k: 'own', i } }));
						redraw();
					},
					K.shapes?.pic?.(i) || el('canvas', { width: 144, height: 144, class: 'pic' }),
				),
			),
		);
		const fine = q.r
			? [
					T.fine([
						num(
							'Size',
							() => sqrt((one().r.s - 20) / 780),
							v => rs({ s: round(20 + v * v * 780) }),
							0,
							0,
						),
						num(
							'Space',
							() => one().r.g / 1500,
							v => rs({ g: round(v * 1500) }),
							0,
							0,
						),
						num(
							'Direction',
							() => one().r.d / 90,
							v => rs({ d: round(v * 90) }),
						),
						num(
							'Bigger in the middle',
							() => one().r.m / 100,
							v => rs({ m: round(v * 100) }),
						),
						num(
							'Up or down',
							() => (one().r.y || 0) / 300,
							v => rs({ y: round(v * 300) || undefined }),
						),
						num(
							'How many (left end: all the way)',
							() => (one().r.n || 0) / 30,
							v => rs({ n: round(v * 30) || undefined, x: one().r.x ?? 50 }),
							0,
							0,
						),
						...(q.r.n
							? [
									num(
										'Where',
										() => (one().r.x ?? 50) / 100,
										v => rs({ x: round(v * 100) }),
										0,
										0,
									),
								]
							: []),
					]),
				]
			: [];
		setTimeout(() => {
			const r = document.querySelector('#body .skinds');
			const b = r?.querySelector('[aria-pressed=true]') || r?.children[Object.keys(KINDS).indexOf(q.k)];
			if (r && b && r.scrollWidth > r.clientWidth)
				r.scrollLeft = b.offsetLeft - r.offsetLeft - (r.clientWidth - b.offsetWidth) / 2;
		}, 0);
		return T.page(
			...(K.room?.open ? [K.room.grip()] : []),
			T.h3('Your line becomes'),
			el(
				'div',
				{ class: 'tiles skinds' },
				Object.keys(KINDS).map(k =>
					PN.tile(k, KINDS[k].n, k === q.k, () => become(k), picture(k, k === q.k ? q.c : KINDS[k].c)),
				),
			),
			...(more.length ? [el('div', { class: 'ftags wrap' }, more)] : []),
			...ends,
			T.fine(sl),
			T.h3('Row of shapes along it'),
			rows,
			...(lined.length ? [el('div', { class: 'ftags wrap' }, lined)] : []),
			...fine,
			...times,
			top,
		);
	}
	const dock = () => {
		const q = one();
		return q
			? {
					cols: ['Main', 'Edge', 'Metal', ...(q.r ? ['Row'] : [])],
					first: () => [...KINDS[q.k].c, ...(q.r ? ['#d4d8e4'] : [])],
					get: i => (i < 3 ? one()?.c[i] : one()?.r?.c) || '#ffffff',
					set: (i, h) => {
						if (i < 3) change({ c: one().c.map((v, j) => (j === i ? h : v)) });
						else change({ r: { ...one().r, c: h } });
					},
					how: live,
				}
			: null;
	};
	return {
		down,
		move,
		up,
		key,
		tap,
		handles,
		lens,
		page,
		dock,
		refresh() {
			if (!one()) sel = -1;
			mode = '';
			G = still = null;
			tools();
		},
		get held() {
			return !!G;
		},
		get sel() {
			return sel;
		},
		get mode() {
			return mode;
		},
		choose,
		begin(m) {
			mode = m;
			sel = -1;
			tools();
			redraw();
		},
	};
}
