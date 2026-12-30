// Panels on the page: pieces of cloth in layers
import * as THREE from 'three';
import { cleanPanels, MAXPANELS, MAXTIERS, READY, PLAIN, isTier, beside } from '../z/panels.js';
import { workPose } from './workpose.js';
import { makeLens } from './lens.js';
import { makeRoom } from './room.js';
import { icon } from './icons.js';
import { makeHints } from './hints.js';

// what can be picked for now. Tabard, apron and tails wait until they lie right on somebody who sits
const OPEN = ['tiers', 'long', 'half'];
const EDGE = [
	['', 'Smooth'],
	['zigzag', 'Zigzag'],
	['scallop', 'Scalloped'],
	['torn', 'Torn'],
];
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const HEM = {
	'': 'V22H4Z',
	zigzag: 'V20L39 27L34 20L29 27L24 20L19 27L14 20L9 27L4 20Z',
	scallop: 'V20Q39 29 34 20Q29 29 24 20Q19 29 14 20Q9 29 4 20Z',
	torn: 'V20L41 26L37 19L33 24L30 18L25 28L21 20L17 23L12 18L8 26L4 20Z',
};
export function paneling(K, PN) {
	const { el, $, S, edit, tint, toast, view } = K;
	const stage = $('stage');
	const cvs = $('view');
	const box = $('handles');
	const lim = (v, a, b) => Math.min(b, Math.max(a, v));
	const V = new THREE.Vector3();
	const T = new THREE.Vector3();
	const glass = makeLens(stage, cvs);
	let sel = -1;
	let drag = null;
	let open = null;
	const L = () => S.cfg.panels || [];
	const one = () => L()[sel];
	const put = l => {
		if (l.length) S.cfg.panels = l;
		else delete S.cfg.panels;
	};
	const on = () => PN.cur?.id === 'panels' && K.free();
	const redraw = () => PN.draw(true);
	const tiers = () => L().filter(isTier);
	const caped = () => (S.cfg.cape?.s || 'none') !== 'none';
	const change = o => put(L().map((q, i) => (i === sel ? cleanPanels([{ ...q, ...o }])[0] || q : q)));
	const full = () => toast('That is all ' + MAXPANELS + ' panels. Remove one to add another.');
	const behind = q => !isTier(q) && q.at > 90 && q.at < 270;
	const inOrder = () => [...tiers().sort((a, b) => a.len - b.len), ...L().filter(q => !isTier(q))];
	const name = q =>
		isTier(q)
			? tierName(q)
			: q.at > 135 && q.at < 225 && q.span > 120
				? 'Half skirt'
				: q.from === 'shoulders'
					? 'Long panel'
					: 'Panel';
	// worn from the top down
	const tierName = q => {
		const T = tiers().sort((a, b) => a.len - b.len);
		const k = T.indexOf(q);
		return T.length < 2 ? 'Tier' : k === 0 ? 'Top tier' : k === T.length - 1 ? 'Low tier' : 'Middle tier';
	};
	const choose = i => {
		sel = i === sel ? -1 : i;
		open = null;
		redraw();
		if (one()) face();
	};
	const col = q => q.c || PLAIN;
	function start(k) {
		const list = cleanPanels(READY[k][1]);
		if (k === 'tiers' && tiers().length) return addTier();
		if (L().length + list.length > MAXPANELS) return full();
		const full0 = L().length;
		edit(c => {
			c.panels = [...(c.panels || []), ...list];
			if (k === 'tiers' && c.outer.o.worn === 'draped') {
				c.outer.o.worn = '';
				if (c.outer.s !== 'none')
					toast('The jacket is worn as usual again: tiers take its place on the shoulders.');
			}
			if (k === 'tiers' && caped()) {
				c.cape.s = 'none';
				toast('The cape came off: tiers take its place. Undo brings it back.');
			}
		});
		sel = full0;
		open = null;
		redraw();
		face();
	}
	function addTier() {
		if (tiers().length >= MAXTIERS) return toast('That is all ' + MAXTIERS + ' tiers.');
		if (L().length >= MAXPANELS) return full();
		const low = Math.min(...tiers().map(q => q.len));
		const q = cleanPanels([{ ...tiers().find(t => t.len === low), len: Math.max(8, low - 18) }])[0];
		edit(c => {
			c.panels = [...c.panels, q];
		});
		sel = L().length - 1;
		open = null;
		redraw();
	}
	function copy() {
		if (isTier(one())) return addTier();
		if (L().length >= MAXPANELS) return full();
		const q = structuredClone(one());
		const free = q.from === 'shoulders' ? beside(L(), sel) : null;
		if (free !== null) {
			q.at = free;
			if (q.slant) q.slant = -q.slant;
		} else {
			q.lay = Math.min(9, (q.lay || 0) + 1);
			q.len = Math.max(8, q.len - 14);
		}
		edit(c => {
			c.panels = [...c.panels, cleanPanels([q])[0]];
		});
		sel = L().length - 1;
		open = null;
		redraw();
	}
	function remove() {
		const n = name(one());
		edit(() => put(L().filter((_, i) => i !== sel)));
		sel = -1;
		open = null;
		redraw();
		toast(n + ' deleted. Undo brings it back.');
	}
	// the camera turns to the side the piece hangs on and comes as close as its size allows
	let aim = false;
	let framed = 0;
	const zone = () => 'full';
	function face() {
		const q = one();
		const a = isTier(q) ? 0.18 : (q.at > 180 ? q.at - 360 : q.at) * RAD + 0.18;
		view.zone = 'full';
		view.gy = a + Math.round((view.yaw - a) / TAU) * TAU;
		aim = true;
	}

	function closer(g) {
		const B = view.box;
		const seat = K.seat?.();
		if (!B || !seat) return;
		const t = Math.tan((K.cam().fov * Math.PI) / 360);
		const free = Math.max(0.3, (B.h - B.t - B.b) / B.h);
		const up = (g.tier ? g.h.av.J.J_Bip_L_UpperArm[1] + 0.07 : g.high + 0.05) * g.scale;
		const down = (g.low - 0.1) * g.scale;
		const d = Math.max((up - down) / 2 / (t * free), (g.broad * g.scale * 0.92) / 2 / ((t * B.w) / B.h));
		const y = (up + down) / 2;
		view.gz = lim(d / seat.d, 0.25, 1.1);
		view.py = 0;
		view.look = () => [0, y];
		framed = g.low;
	}

	// the finished cloth, opened for pulling
	function cloth() {
		const h = K.hero();
		const q = one();
		if (!h || !q) return null;
		if (open?.h === h && open.sel === sel) return open;
		const tier = isTier(q);
		const key = tier
			? 'cape'
			: 'panel' +
				L()
					.slice(0, sel)
					.filter(p => !isTier(p)).length;
		const mesh = h.meshes?.find(m => m.userData.key === key);
		if (!mesh) return null;
		const G = mesh.geometry;
		const P = G.attributes.position;
		const U = G.attributes.uv;
		const R = G.attributes.aRest.array;
		const n = P.count;
		const order = tiers().sort((a, b) => b.len - a.len);
		const reg = tier ? [0, 6, 3][order.indexOf(q)] : -1;
		const mine = new Uint8Array(n);
		const e = new Float32Array(n);
		const y0 = h.av.J.J_Bip_C_Neck[1];
		const y9 = h.av.J.J_Bip_L_Foot[1] + 0.03;
		const mid = tier ? 0 : (q.at > 180 ? q.at - 360 : q.at) * RAD;
		const A = tier ? Math.PI : (q.span * RAD) / 2;
		const zc = h.av.B.J.J_Bip_C_Hips[2];
		let top = -9;
		let high = -9;
		for (let i = 0; i < n; i++) {
			high = Math.max(high, P.array[i * 3 + 1]);
			if (tier && Math.floor(U.getX(i)) !== reg) continue;
			mine[i] = 1;
			const a = Math.atan2(R[i * 3], R[i * 3 + 2] - zc) - mid;
			e[i] = tier ? Math.sin(a) : lim(Math.atan2(Math.sin(a), Math.cos(a)) / A, -1, 1);
			top = Math.max(top, R[i * 3 + 1]);
		}
		// the lowest points in the middle and at the left side of the hem carry the dots
		const low = (want, far) => {
			let y = 9;
			let best = -1;
			for (let i = 0; i < n; i++)
				if (
					mine[i] &&
					Math.abs(e[i] - want) < far &&
					(!tier || want || R[i * 3 + 2] > zc) &&
					R[i * 3 + 1] < y
				) {
					y = R[i * 3 + 1];
					best = i;
				}
			return best;
		};
		const dots = { len: low(0, 0.1), side: low(tier ? 0.97 : 0.93, 0.09), turn: -1 };
		const hem = R[Math.max(0, dots.len) * 3 + 1];
		const worn = P.array.slice();
		const most = order[0]?.len || 1;
		const part = 0.14 + (0.68 * most) / 100;
		if (!tier) {
			let y = -9;
			for (let i = 0; i < n; i++)
				if (mine[i] && Math.abs(e[i]) < 0.12 && R[i * 3 + 1] > y) {
					y = R[i * 3 + 1];
					dots.turn = i;
				}
		} /* the highest point in the middle */
		let lowest = 9;
		let highest = -9;
		let broad = 0;
		for (let i = 0; i < n; i++)
			if (mine[i]) {
				lowest = Math.min(lowest, worn[i * 3 + 1]);
				highest = Math.max(highest, worn[i * 3 + 1]);
				broad = Math.max(broad, Math.abs(worn[i * 3]) * 2);
			}
		return (open = {
			h,
			sel,
			tier,
			mesh,
			mid,
			A,
			low: lowest,
			high: highest,
			broad,
			fresh: true,
			scale: h.group.scale.y,
			per: tier ? ((y0 - y9) * part) / most : (high - y9) / 100,
			wide: tier ? 0.12 : 0.55 * A * 0.17,
			ring: dots.turn < 0 ? 0 : Math.max(0.06, Math.hypot(worn[dots.turn * 3], worn[dots.turn * 3 + 2] - zc)),
			at(k, out) {
				const i = dots[k];
				if (i < 0) return null;
				mesh.getVertexPosition(i, V);
				return out.copy(V).applyMatrix4(mesh.matrixWorld);
			},
			preview(o) {
				const turn = tier ? 0 : ((((o.at - q.at) % 360) + 540) % 360) - 180;
				const sn = Math.sin(turn * RAD);
				const cs = Math.cos(turn * RAD);
				const B = P.array;
				const dl = -(o.len - q.len) * this.per;
				const ds = (((o.slant || 0) - (q.slant || 0)) / 100) * 0.09;
				const dw = (((o.wide || 0) - (q.wide || 0)) / 100) * this.wide;
				for (let i = 0; i < n; i++) {
					if (!mine[i]) continue;
					const t = lim((top - R[i * 3 + 1]) / Math.max(0.02, top - hem), 0, 1.1);
					const a = mid + (tier ? Math.atan2(R[i * 3], R[i * 3 + 2] - zc) : e[i] * A);
					const w = dw * t * (tier ? 1 : Math.abs(e[i]));
					B[i * 3] = worn[i * 3] + (tier ? Math.sin(a) : Math.sign(e[i]) * Math.cos(a)) * w;
					B[i * 3 + 1] = worn[i * 3 + 1] + (dl + ds * e[i]) * t;
					B[i * 3 + 2] = worn[i * 3 + 2] + (tier ? Math.cos(a) : -Math.sign(e[i]) * Math.sin(a)) * w;
					if (turn) {
						const x = B[i * 3];
						const z = B[i * 3 + 2] - zc;
						B[i * 3] = x * cs + z * sn;
						B[i * 3 + 2] = z * cs - x * sn + zc;
					}
				}
				P.needsUpdate = true;
			},
			reset() {
				P.array.set(worn);
				P.needsUpdate = true;
			},
		});
	}

	// the buttons for the piece in hand, as in Shapes
	const root = document.documentElement;
	const css = el('style');
	css.textContent =
		'#lbtns{position:absolute;left:8px;top:0;z-index:3;display:grid;grid-template-columns:repeat(2,48px);gap:6px;pointer-events:none}#lbtns[hidden]{display:none}#lbtns button{pointer-events:auto;width:48px;height:48px;min-height:0;padding:0;border-radius:50%;display:grid;place-content:center;justify-items:center;background:#101116e6;color:#fff;font:700 11px/1 var(--cond)}#lbtns svg{width:19px;height:19px}#lbtns button[aria-pressed=true]{background:var(--hot);color:var(--hotink)}#lbtns button:last-child{grid-column:1/-1;width:auto;height:44px;border-radius:22px;background:var(--hot);color:var(--hotink);grid-auto-flow:column;align-items:center;gap:6px;font-size:15px}.layering #left,.layering #veil,.layering #past,.layering #kind{display:none!important}.drawing #lbtns{display:none}.roam #lbtns{display:none}.layh>svg{position:absolute;inset:-22px;width:88px;height:88px;fill:#fff;stroke:#101116;stroke-width:3;paint-order:stroke;opacity:0;pointer-events:none}.layh.held>svg{opacity:1}';
	document.head.append(css);
	const flip = () => {
		edit(() =>
			change(
				isTier(one())
					? { slant: -(one().slant || 0) }
					: { slant: -(one().slant || 0), at: (360 - one().at) % 360 },
			),
		);
		open = null;
		redraw();
	};
	const BTN = [
		['flip', 'Mirror', flip],
		['copy', 'Copy', copy],
		['palette', 'Colour', () => PN.colour(), () => PN.mode === 'colour'],
		['bin', 'Delete', remove],
		['check', 'Done', () => choose(sel)],
	];
	const tools = el('div', { id: 'lbtns', role: 'group', 'aria-label': 'This layer', hidden: true });
	stage.append(tools);
	const fill = () =>
		tools.replaceChildren(
			...BTN.map(([k, t, fn, lit]) => {
				const b = el('button', { 'aria-label': t, onclick: fn });
				b.innerHTML = icon(k);
				b.append(el('span', { textContent: t }));
				if (lit) b.setAttribute('aria-pressed', !!lit());
				return b;
			}),
		);

	// dots
	const DOT = {
		len: 'Pull the hem longer or shorter',
		side: 'Pull the side of the hem: up and down slants it, outwards makes it wider',
		turn: 'Slide the panel round the body',
	};
	const H = Object.fromEntries(
		Object.keys(DOT).map(k => {
			const b = el('button', { 'aria-label': DOT[k], class: 'pullh layh' }, el('i'));
			b.insertAdjacentHTML(
				'beforeend',
				'<svg viewBox="0 0 88 88" aria-hidden="true"><path d="' +
					(k === 'turn' ? '' : 'M44 2L52 13H36ZM44 86L36 75H52Z') +
					(k !== 'len' ? 'M2 44L13 36V52ZM86 44L75 52V36Z' : '') +
					'"/></svg>',
			);
			b.style.display = 'none';
			b.dataset.panel = k;
			box.append(b);
			return [k, b];
		}),
	);
	const tips = (K.tips ||= makeHints(stage));
	tips.name(H.len, 'Length');
	tips.name(H.side, 'Slant and width');
	tips.name(H.turn, 'Place');
	let helped = false;
	const px = v => {
		V.copy(v).project(K.cam());
		return [((V.x + 1) / 2) * stage.clientWidth, ((1 - V.y) / 2) * stage.clientHeight, V.z];
	};
	const under = (x, y, z) => {
		const r = stage.getBoundingClientRect();
		return new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, z).unproject(
			K.cam(),
		);
	};
	// a dot on the far side of the figure stays away until somebody turns it round
	const seen = (g, k) => {
		const c = K.cam().position;
		const h = g.h.group;
		const a = Math.atan2(c.x - h.position.x, c.z - h.position.z) - h.rotation.y;
		const d = k !== 'side' ? g.mid : g.mid + g.A * (g.tier ? 0.5 : 0.93);
		return Math.abs(Math.atan2(Math.sin(a - d), Math.cos(a - d))) < (k !== 'side' ? 1.45 : 2.2);
	};
	// two dots closer than a finger is wide move apart, and stay moved while one of them is pulled
	const FINGER = 48;
	const moved = {};
	function apart(at) {
		if (drag) {
			const q = at[drag.k];
			const m = moved[drag.k];
			if (q && m) {
				q[0] += m[0];
				q[1] += m[1];
			}
			return;
		}
		for (const k in moved) delete moved[k];
		const a = at.len;
		const b = at.side;
		if (!a || !b) return;
		const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
		if (d >= FINGER) return;
		const x = d > 2 ? (a[0] - b[0]) / d : -1;
		const y = d > 2 ? (a[1] - b[1]) / d : 0;
		const m = (FINGER - d) / 2;
		moved.len = [x * m, y * m];
		moved.side = [-x * m, -y * m];
		a[0] += x * m;
		a[1] += y * m;
		b[0] -= x * m;
		b[1] -= y * m;
	}
	let posed = false;
	let kind = null;
	function handles() {
		if (kind !== S.cfg.kind) {
			kind = S.cfg.kind;
			open = null;
		}
		const v = on() && !!one();
		if (v !== posed) {
			posed = v;
			v ? workPose.on('panels') : workPose.off('panels');
			if (v) box.hidden = false;
			else if (K.free()) box.hidden = true;
			const room = (K.room ||= makeRoom({ view, size: () => K.size() }));
			v ? room.on('panels') : room.off('panels');
			root.classList.toggle('layering', v);
			tools.hidden = !v;
			if (v) {
				fill();
				redraw(); /* now with the handle that folds it */
			} else {
				view.look = null;
				view.gz = 1;
				drag = null;
				if (helped) {
					tips.stop();
					helped = false;
				}
			}
		}
		if (v) tools.style.top = (view.box?.t || 60) + 'px';
		if (v) for (const n of ['hroot', 'htip']) $(n).hidden = true;
		const g = v && cloth();
		const at = {};
		for (const k in H) {
			const p = g && (drag ? drag.k === k : seen(g, k)) && g.at(k, T);
			if (p) at[k] = px(p);
		}
		if (g && !drag && (aim || (g.fresh && Math.abs(g.low - framed) > 0.06))) {
			aim = false;
			closer(g);
		}
		if (g && at.len && !helped && !tips.knows('layers')) {
			helped = true;
			tips.drag('layers', () => H.len);
		}
		if (g) g.fresh = false;
		apart(at);
		for (const k in H) {
			const q = at[k];
			H[k].style.display = q ? '' : 'none';
			if (q) H[k].style.translate = `${q[0].toFixed(1)}px ${q[1].toFixed(1)}px`;
		}
	}
	for (const k in H) {
		const b = H[k];
		b.onpointerdown = e => {
			const g = cloth();
			if (drag || !g) return;
			const p = g.at(k, new THREE.Vector3());
			if (!p) return;
			e.preventDefault();
			b.setPointerCapture(e.pointerId);
			const z = px(p)[2];
			const a = g.h.group.rotation.y + g.mid + (k === 'turn' ? 0 : g.tier ? Math.PI / 2 : g.A);
			drag = {
				k,
				id: e.pointerId,
				z,
				p0: under(e.clientX, e.clientY, z),
				out: g.tier
					? new THREE.Vector3(Math.sin(a), 0, Math.cos(a))
					: new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)),
				from: { ...one() },
				now: null,
				due: 0,
			};
			b.classList.add('held');
			tools.hidden = true;
			if (e.pointerType === 'touch') glass.at(e.clientX, e.clientY);
		};
		b.onpointermove = e => {
			if (!drag || drag.id !== e.pointerId) return;
			if (e.pointerType === 'touch') glass.at(e.clientX, e.clientY);
			const g = cloth();
			if (!g) return;
			const page = document.getElementById('panel');
			if (!drag.slid && K.room?.open && page && e.clientY > page.getBoundingClientRect().top - 44) {
				drag.slid = true;
				K.room.drawing(true);
			}
			const d = under(e.clientX, e.clientY, drag.z).sub(drag.p0).divideScalar(g.scale);
			const f = drag.from;
			drag.now =
				k === 'turn'
					? { at: ((Math.round(f.at + lim(d.dot(drag.out) / g.ring, -1.5, 1.5) / RAD) % 360) + 360) % 360 }
					: k === 'len'
						? { len: lim(Math.round(f.len - d.y / g.per), 5, 100) }
						: {
								slant: lim(Math.round((f.slant || 0) + (d.y / 0.09) * 100), -100, 100),
								wide: lim(Math.round((f.wide || 0) + (d.dot(drag.out) / g.wide) * 100), -100, 100),
							};
			drag.due ||= requestAnimationFrame(() => {
				if (!drag) return;
				drag.due = 0;
				g.preview({ ...drag.from, ...drag.now });
			});
		};
		b.onpointerup = b.onpointercancel = e => {
			if (!drag || drag.id !== e.pointerId) return;
			const q = drag;
			cancelAnimationFrame(q.due);
			drag = null;
			glass.off();
			b.classList.remove('held');
			tools.hidden = false;
			if (q.slid) K.room?.drawing(false);
			if (!q.now) return;
			tips.done('layers');
			if (e.type === 'pointercancel') {
				open?.reset();
				return;
			}
			edit(() => change(q.now));
			open = null;
			redraw();
		};
	}

	// the page in the panel
	const svg = (cls, w, h, ...paths) => {
		const N = 'http://www.w3.org/2000/svg';
		const s = document.createElementNS(N, 'svg');
		s.setAttribute('viewBox', `0 0 ${w} ${h}`);
		if (cls) s.setAttribute('class', cls);
		else {
			s.setAttribute('width', w);
			s.setAttribute('height', h);
		}
		for (const [d, fill] of paths) {
			const p = document.createElementNS(N, 'path');
			p.setAttribute('d', d);
			p.setAttribute('fill', fill || 'currentColor');
			s.append(p);
		}
		return s;
	};
	const hemPic = k => svg('', 48, 30, ['M4 4H44' + HEM[k]]);
	// small pictures: each piece as it hangs, in its own colour
	const layer = (q, y, w) => {
		const x = 24 - w / 2;
		const h = 4 + q.len * 0.22;
		const t = (q.slant || 0) * 0.03;
		return [`M${x + 3} ${y}H${x + w - 3}L${x + w} ${y + h - t}L${x} ${y + h + t}Z`, col(q)[0]];
	};
	const pic = l =>
		svg(
			'pic',
			48,
			48,
			['M20 4a4 4 0 1 0 8 0a4 4 0 1 0-8 0M15 11H33L31 27L33 44H26L24 30L22 44H15L17 27Z', '#8a90a8'],
			...(l.every(behind)
				? [
						['M18.5 5Q18 -1 24 -1T29.5 5L30.5 13Q24 16 17.5 13Z', '#4b5170'],
						['M23.6 14V25H24.4V14Z', '#6d7390'],
					]
				: []),
			...[...l].sort((a, b) => b.len - a.len).map(q => layer(q, isTier(q) ? 11 : 25, isTier(q) ? 30 : 22)),
		);
	const chip = (t, lit, fn) => {
		const b = el('button', { textContent: t, onclick: fn });
		if (lit !== null) b.setAttribute('aria-pressed', lit);
		return b;
	};
	function page(T) {
		if (!one()) sel = -1;
		if (!tools.hidden) fill();
		const q = one();
		const n = L().length;
		const isFull = n >= MAXPANELS;
		const worn = n
			? [
					T.h3('On the character, ' + n + ' of ' + MAXPANELS),
					el(
						'div',
						{ class: 'tiles six' },
						inOrder().map(v => {
							const i = L().indexOf(v);
							return PN.tile(i, name(v), i === sel, () => choose(i), pic([v]));
						}),
					),
				]
			: [];
		const can = OPEN.filter(k => k !== 'tiers' || tiers().length < MAXTIERS);
		const more = isFull
			? [T.note('That is all ' + MAXPANELS + '. Remove one to add another.')]
			: [
					T.h3(n ? 'Add another' : 'Start with'),
					el(
						'div',
						{ class: 'tiles six' },
						can.map(k =>
							PN.tile(
								k,
								k === 'tiers' && tiers().length ? 'One more tier' : READY[k][0],
								false,
								() => start(k),
								pic(k === 'tiers' && tiers().length ? READY[k][1].slice(-1) : READY[k][1]),
							),
						),
					),
				];
		const hidden =
			tiers().length && caped()
				? [
						T.note('A cape is on, so the tiers are not shown.'),
						el('div', { class: 'ftags wrap' }, [
							chip('Take the cape off', null, () => {
								edit(c => {
									c.cape.s = 'none';
								});
								redraw();
							}),
						]),
					]
				: [];
		if (!q)
			return T.page(
				...worn,
				...hidden,
				...more,
				...(worn.length ? [] : [T.note('Pick a layer of cloth, then pull the dots at its hem.')]),
			);
		const num = (n, k, lo = -1, d = 0) =>
			T.range(
				n,
				() => (one()?.[k] ?? 0) / 100,
				v => {
					change({ [k]: Math.round(v * 100) });
				},
				d,
				lo,
			);
		const edges = el(
			'div',
			{ class: 'three four shapes' },
			EDGE.map(([k, t]) => {
				const b = el(
					'button',
					{
						onclick: () => {
							edit(() => change({ edge: k || undefined }));
							open = null;
							redraw();
						},
					},
					hemPic(k),
					el('span', { textContent: t }),
				);
				b.setAttribute('aria-pressed', (q.edge || '') === k);
				return b;
			}),
		);
		return T.page(
			...(K.room?.open ? [K.room.grip()] : []),
			...hidden,
			T.h3('Edge'),
			edges,
			...(isTier(q) ? [] : [num('How much shows through', 'see', 0)]),
			T.fine([
				num('Length', 'len', 0.05),
				num('Width at the hem', 'wide'),
				num('Slant', 'slant'),
				...(q.edge ? [num('Size of the edge', 'size')] : []),
				num('Softness', 'fall', 0),
				...(isTier(q)
					? []
					: [
							T.range(
								'How far round',
								() => one().span / 170,
								v => {
									change({ span: Math.round(v * 170) });
								},
								1,
								0.1,
							),
						]),
			]),
			...worn,
			...more,
		);
	}
	const dock = () =>
		one()
			? {
					cols: ['Colour', 'Inside'],
					first: () => PLAIN,
					get: i => col(one())[i],
					set: (i, h) => {
						if (i && isTier(one()))
							put(L().map(p => (isTier(p) ? { ...p, c: [col(p)[0], h] } : p))); /* tiers share their inside */
						else change({ c: col(one()).map((v, j) => (j === i ? h : v)) });
					},
					how: tint,
				}
			: null;

	// fingers
	const ray = new THREE.Raycaster();
	const hit = (x, y) => {
		const h = K.hero();
		if (!h || !L().length) return -1;
		const r = cvs.getBoundingClientRect();
		ray.setFromCamera(
			new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2),
			K.cam(),
		);
		const f = ray.intersectObjects(
			h.meshes.filter(m => m.visible),
			false,
		)[0];
		const k = f?.object.userData.key;
		if (!f) return -1;
		if (/^panel\d+$/.test(k)) {
			let n = +k.slice(5);
			return L().findIndex(p => !isTier(p) && !n--);
		}
		if (k === 'cape' && tiers().length && !caped()) {
			const reg = Math.floor(f.object.geometry.attributes.uv.getX(f.face.a));
			const t = tiers().sort((a, b) => b.len - a.len)[{ 0: 0, 6: 1, 3: 2 }[reg] ?? 0];
			return L().indexOf(t);
		}
		return -1;
	};
	function tap(x, y) {
		if (!on()) return false;
		const i = hit(x, y);
		if (i >= 0) {
			if (i !== sel) choose(i);
			return true;
		}
		if (one()) {
			choose(sel);
			return true;
		}
		return false;
	}
	const key = e => {
		if (!on() || !one()) return false;
		if (e.code === 'Delete' || e.code === 'Backspace') {
			remove();
			return true;
		}
		if (e.code === 'Escape') {
			choose(sel);
			return true;
		}
		return false;
	};
	return {
		down: () => false,
		move: () => false,
		up: () => false,
		key,
		tap,
		handles,
		lens: () => {
			if (drag) glass.draw();
		},
		page,
		dock,
		zone,
		refresh() {
			open = null;
			if (!one()) sel = -1;
		},
		get held() {
			return !!drag;
		},
		get sel() {
			return sel;
		},
		choose,
	};
}
