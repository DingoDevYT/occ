// "Shape it": the face pulled into shape by its dots
import * as THREE from 'three';
import { makeRoom } from './room.js';
import { makeLens } from './lens.js';
import { makeHints, faceBox } from './hints.js';
import { workPose } from './workpose.js';
import { quickFace, browSpot } from '../z/features.js';
import { G } from '../z/shade.js';
import { irisDraw } from './config.js';
import { X } from './catalog.js';

const GROUPS = [
	['eye', 'Eyes'],
	['lash', 'Lashes'],
	['brow', 'Brows'],
	['mouth', 'Mouth'],
	['face', 'Face'],
];
const READY = {
	face: ['shape'],
	eye: ['eyes', 'eyes'],
	lash: ['lashes', 'lashes'],
	brow: ['brows', 'brows'],
	mouth: ['mouth', 'mouth'],
};
const lim = (v, a = -1, b = 1) => Math.min(b, Math.max(a, v));
const copy = o => (o ? structuredClone(o) : o);
const zero = p => !p || !Object.keys(p).length;
// How near the camera goes, as a share of the usual distance for a face
const NEAR = { eye: 0.4, lash: 0.42, brow: 0.48, mouth: 0.46, face: 0.64 };
// Two dots pull the same value in two directions: the tip of the chin and its side
const VAL = k => (k === 'tip' ? 'chin' : k);

export function shapeFace(K, PN, { el, ib, note, page, h3, go, close }) {
	const { $, S, show, commit, toast, view } = K;
	const box = $('handles');
	const stage = $('stage');
	const V = new THREE.Vector3();
	const room = (K.room ||= makeRoom({ view, size: () => K.size() }));
	let on = false;
	let group = 'eye';
	let side = 1;
	let small = false;
	let whole = false;
	let stillT = 0;
	let lateT = 0;
	let before = null;
	let base = null;
	let drag = null;
	let lens = null;
	let redraw = () => {};
	const pts = g => S.cfg.feat.pts?.[g] || {};
	const linked = g => !pts(g).R;
	const right = () => side < 0 && !linked(group);
	// always a new list of choices: the figure on the page keeps the one it was built from
	const lay = all => {
		const { pts, ...f } = S.cfg.feat;
		S.cfg.feat = all && Object.keys(all).length ? { ...f, pts: all } : f;
	};
	const read = (g, k, i, far) => {
		const p = pts(g);
		return (far && p.R ? p.R[k] : p[k])?.[i] || 0;
	};
	function write(g, k, i, v, far) {
		const all = { ...(S.cfg.feat.pts || {}) };
		const p = copy(all[g]) || {};
		const to = far && p.R ? p.R : p;
		const l = [...(to[k] || [])];
		while (l.length <= i) l.push(0);
		l[i] = Math.round(lim(v) * 50) / 50;
		to[k] = l;
		all[g] = p;
		lay(all);
	}

	// the figure on the page
	const meshes = re => (K.hero()?.meshes || []).filter(m => m.userData.key === 'body' && re.test(m.name));
	const pieces = () => {
		const h = K.hero();
		const F = Object.values(base.P);
		return F.map(p => ({
			p,
			m: h.meshes.filter(
				m =>
					m.userData.key === 'body' &&
					m.name === p.name &&
					(F.filter(q => q.name === p.name).length < 2 ||
						m.geometry.attributes.position.count >= 300 === p.n >= 300),
			),
		})).filter(q => q.m.length);
	};
	// What the face looks like now and where every point of it started, so that a pull can be laid on top
	function hold() {
		const h = K.hero();
		if (!h?.av?.B || !h.cfg?.face) return null;
		held = null;
		heldBy = h;
		base = quickFace(h.av.B, h.cfg, group === 'face');
		const L = pieces().map(({ p, m }) => {
			const at = m[0].geometry.attributes.position;
			const n = at.count;
			const a0 = Float32Array.from(at.array);
			let ma = 0;
			let mb = 0;
			let va = 0;
			let vb = 0;
			for (let i = 0; i < p.n; i++) {
				ma += a0[i * 3 + 1] / p.n;
				mb += p.pos[i * 3 + 1] / p.n;
			}
			for (let i = 0; i < p.n; i++) {
				va += (a0[i * 3 + 1] - ma) ** 2;
				vb += (p.pos[i * 3 + 1] - mb) ** 2;
			}
			const near = [];
			for (let i = p.n; i < n; i++) {
				const b = [
					[9, 0],
					[9, 0],
					[9, 0],
				];
				for (let j = 0; j < p.n; j++) {
					const d =
						(a0[i * 3] - a0[j * 3]) ** 2 +
						(a0[i * 3 + 1] - a0[j * 3 + 1]) ** 2 +
						(a0[i * 3 + 2] - a0[j * 3 + 2]) ** 2;
					if (d < b[2][0]) {
						b[2] = [d, j];
						b.sort((x, y) => x[0] - y[0]);
					}
				}
				const w = b.map(q => 1 / (q[0] + 1e-9));
				const s = w[0] + w[1] + w[2];
				near.push(b.map((q, k) => [q[1], w[k] / s]));
			} // the finer points around a nose go along with their neighbours
			return {
				key: p.name + '|' + p.n,
				name: p.name,
				n: p.n,
				from: p.pos,
				a0,
				at,
				m,
				near,
				k: Math.sqrt(va / (vb || 1)) || 1,
				map: m.map(q => q.material.map),
			};
		});
		{
			const f = L.find(o => /Face_00_SKIN/.test(o.name) && o.n > 300);
			const b = L.find(o => /Body_00_SKIN/.test(o.name));
			if (f && b) b.k = f.k;
		}
		/* the neck goes along at the size of the head */ return L;
	}
	const now = () => {
		const c = K.hero().cfg;
		return { ...c, face: { ...c.face, feat: S.cfg.feat } };
	};
	let held = null;
	let heldBy = null;
	const paint = () => {
		if (!held || heldBy !== K.hero()) held = hold();
		if (!held) return;
		const q = quickFace(K.hero().av.B, now(), group === 'face');
		for (const o of held) {
			const p = q.P[o.key];
			if (!p) continue;
			const A = o.at.array;
			for (let i = 0; i < o.n * 3; i++) A[i] = o.a0[i] + (p.pos[i] - o.from[i]) * o.k;
			o.near.forEach((l, j) => {
				const i = (o.n + j) * 3;
				for (let c = 0; c < 3; c++) {
					let d = 0;
					for (const [v, w] of l) d += (p.pos[v * 3 + c] - o.from[v * 3 + c]) * w;
					A[i + c] = o.a0[i + c] + d * o.k;
				}
			});
			o.at.needsUpdate = true;
			if (p.map) for (const m of o.m) if (m.material.map !== p.map) m.material.map = p.map;
		}
		const f = S.cfg.feat.pts?.brow?.over?.[0] || 0;
		for (const m of K.hero().peek || []) if (/Brow/.test(m.name)) m.userData.over = f;
		return q;
	};

	// keeping still, building
	const still = (wait = 500) => {
		clearTimeout(stillT);
		view.still = false;
		if (!on) return;
		const hold = () => {
			if (!on) return;
			if ((K.hero()?.want?.eye_close || 0) > 0.03 || workPose.share < 0.999) {
				stillT = setTimeout(hold, 90);
				return;
			}
			view.still = true;
		};
		stillT = setTimeout(hold, wait);
	}; // never in the middle of a blink
	const later = () =>
		K.settled?.().then(() => {
			if (!on || drag) return;
			spots = null;
			held = null;
			still();
		});
	const save = () => {
		clearTimeout(lateT);
		lateT = 0;
		clearTimeout(stillT);
		view.still = false;
		show();
		commit();
		later();
	};
	// a slider: the light picture at once, the real one when it rests
	const sliding = () => {
		paint();
		clearTimeout(lateT);
		lateT = setTimeout(() => {
			lateT = 0;
			if (!on) return;
			clearTimeout(stillT);
			view.still = false;
			show();
			later();
		}, 260);
	};

	const veiled = new Map();
	const KEEP = [
		'transparent',
		'blending',
		'blendSrc',
		'blendDst',
		'blendSrcAlpha',
		'blendDstAlpha',
		'blendAlpha',
	];
	let veilBy = null;
	function veil(want) {
		const h = K.hero();
		if (veilBy && (veilBy !== h || !want)) {
			for (const [m, q] of veiled) {
				Object.assign(m.material, q.look);
				m.renderOrder = q.order;
				m.onBeforeRender = q.before;
			}
			veiled.clear();
			veilBy = null;
		}
		if (!want || !h || veilBy === h) return;
		veilBy = h;
		for (const m of h.meshes) {
			if (m.userData.o?.kind !== 'hair' || m.userData.key === 'beard') continue;
			const a = m.material;
			veiled.set(m, {
				look: Object.fromEntries(KEEP.map(k => [k, a[k]])),
				order: m.renderOrder,
				before: m.onBeforeRender,
			});
			Object.assign(a, {
				transparent: true,
				blendSrc: THREE.ConstantAlphaFactor,
				blendDst: THREE.OneMinusConstantAlphaFactor,
				blendSrcAlpha: THREE.OneFactor,
				blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
				blendAlpha: 0.38,
			});
			m.renderOrder = 6;
			m.onBeforeRender = () => {
				a.blending = G.uPass.value > 0.5 ? THREE.NormalBlending : THREE.CustomBlending;
			};
		}
	}

	// the dots Each dot: what it is called, which value it moves, where it sits
	const DOTS = {
		eye: [
			['in', 'Inner corner'],
			['top', 'Upper lid'],
			['out', 'Outer corner'],
			['low', 'Lower lid'],
			['iris', 'Iris'],
		],
		lash: [
			['up', 'Thickness of the lash line'],
			['flick', 'Flick'],
		],
		brow: [
			['in', 'Inner end'],
			['top', 'Highest point'],
			['out', 'Outer end'],
		],
		mouth: [
			['out', 'Corner'],
			['mid', 'Middle'],
			['at', 'The whole mouth'],
		],
		face: [
			['cheek', 'Cheek'],
			['jaw', 'Corner of the jaw'],
			['chin', 'Width of the chin'],
			['tip', 'Tip of the chin'],
		],
	};
	// the names beside the finger, and the dot that says "Drag me" on the first visit
	const SAYS = {
		up: 'Thickness',
		flick: 'Flick',
		at: 'Whole mouth',
		mid: 'Middle',
		cheek: 'Cheek',
		jaw: 'Jaw',
		chin: 'Chin width',
		tip: 'Chin tip',
	};
	const MAIN = { eye: 'out', lash: 'flick', brow: 'top', mouth: 'out', face: 'jaw' };
	const tips = (K.tips ||= makeHints(stage));
	const free = () => faceBox(K.hero(), K.cam(), stage, THREE);
	const nameOf = b => {
		const k = drag?.k || b._k;
		return SAYS[k] || DOTS[group].find(d => d[0] === k)?.[1] || '';
	};
	const AXES = {
		iris: [1, 2],
		mid: [null, 0],
		up: [null, 0],
		cheek: [0, null],
		jaw: [0, null],
		chin: [0, null],
		tip: [null, 1],
	};
	const axes = k => AXES[k] || [0, 1];
	// A pull along the lid moves the dot by this share of the eye's width (HAND in z/features.js)
	const ALONG = 0.24;
	let spots = null;
	function places(q = base) {
		const M = q.M;
		const at = re =>
			Object.values(q.P)
				.filter(p => re.test(p.name))
				.sort((a, b) => b.n - a.n)[0];
		const L = at(/Eyeline/);
		const I = at(/Iris/);
		const F = at(/Face_00_SKIN/);
		const B = at(/Brow/);
		const of = (p, i) => [Math.abs(p.pos[i * 3] - M.cx), p.pos[i * 3 + 1], p.pos[i * 3 + 2]];
		const mine = (p, i, s) => (p.pos[i * 3] - M.cx) * s > 0;
		const rows = (s, v) => {
			const o = [];
			for (let i = 0; i < L.n; i++) if (mine(L, i, s) && Math.abs(L.uv[i * 2 + 1] - v) < 0.004) o.push(i);
			return o;
		};
		const along = (p, l, x) => {
			const L = l.map(i => [of(p, i)[0], i]).sort((a, b) => a[0] - b[0]);
			let k = 0;
			while (k < L.length - 2 && L[k + 1][0] < x) k++;
			const f = lim((x - L[k][0]) / (L[k + 1][0] - L[k][0] || 1), 0, 1);
			return [
				[L[k][1], 1 - f],
				[L[k + 1][1], f],
			];
		};
		const ends = (p, l, f) => l.reduce((a, b) => (f(of(p, b)) > f(of(p, a)) ? b : a));
		const one = i => [[i, 1]];
		const R = {};
		for (const s of [1, -1]) {
			const r = {};
			if (L && I) {
				const u = rows(s, 0.436);
				const d = rows(s, 0.482);
				const all = [];
				for (let i = 0; i < I.n; i++) if (mine(I, i, s)) all.push(i);
				if (u.length && d.length && all.length) {
					const a = ends(L, u, v => -v[0]);
					const b = ends(L, u, v => v[0]);
					const ready = X.features?.eyes?.[S.cfg.feat.eyes];
					const a0 = of(L, a)[0];
					const b0 = of(L, b)[0];
					const far = s < 0 && !linked('eye');
					const lidX = (k, t) =>
						a0 + (b0 - a0) * lim((t ?? 0.5) + read('eye', k, 0, far) * ALONG, 0.14, 0.86);
					r.eye = {
						in: [L, one(a)],
						out: [L, one(b)],
						top: [L, along(L, u, lidX('top', ready?.up?.[1]))],
						low: [L, along(L, d, lidX('low', ready?.lo?.[1]))],
						iris: [
							I,
							[
								ends(I, all, v => v[0]),
								ends(I, all, v => -v[0]),
								ends(I, all, v => v[1]),
								ends(I, all, v => -v[1]),
							].map(i => [i, 0.25]),
						],
					};
					const between = u.reduce(
						(x, i) =>
							Math.abs(of(L, i)[0] - (of(L, a)[0] * 0.35 + of(L, b)[0] * 0.65)) <
							Math.abs(of(L, x)[0] - (of(L, a)[0] * 0.35 + of(L, b)[0] * 0.65))
								? i
								: x,
						u[0],
					);
					const lv = pts('lash');
					r.lash = {
						up: [L, one(between), [0, 3.2 + (lv.up?.[0] || 0) * 3]],
						flick: [L, one(b), [6 + Math.max(-0.7, lv.flick?.[0] || 0) * 6, 3 + (lv.flick?.[1] || 0) * 6]],
					};
				}
			}
			if (B) {
				r.brow = {};
				for (const [k] of DOTS.brow) {
					const [u, v] = browSpot(S.cfg.feat.pts?.brow, s, k);
					const w = inside(B, u, v);
					if (w) r.brow[k] = [B, w];
				}
			}
			if (F && M.lipI) {
				const F0 = M.B.prims.find(p => p.name === F.name && p.n === F.n) || F;
				const l = M.lipI.filter(i => mine(F0, i, s));
				const c = M.lipI.filter(i => Math.abs(F0.pos[i * 3] - M.cx) < 0.0022);
				const mid = (c.length ? c : M.lipI).map((i, _, a) => [i, 1 / a.length]);
				if (l.length)
					r.mouth = { out: [F, one(ends(F0, l, v => v[0]))], mid: [F, mid], at: [F, mid, [0, -15]] };
			}
			if (F) {
				const F0 = M.B.prims.find(p => p.name === F.name && p.n === F.n) || F;
				const near = (x, y) => {
					let b = 9;
					let k = 0;
					for (let i = 0; i < F0.n; i++) {
						if (!mine(F0, i, s)) continue;
						const v = of(F0, i);
						const d = Math.hypot(v[0] - x, v[1] - y) + (v[2] < M.ez - 0.08 ? 1 : 0);
						if (d < b) {
							b = d;
							k = i;
						}
					}
					return one(k);
				};
				const side = t => [F, near(M.out(t), M.ey - t * M.k)];
				r.face = {
					cheek: side(0.44),
					jaw: side(0.78),
					chin: side(0.95),
					tip: [F, near(0, M.ey - 0.99 * M.k)],
				};
			}
			R[s] = r;
		}
		return R;
	}
	// The triangle of a piece that holds a place of its picture
	const inside = (p, u, v) => {
		const I = tri(p);
		let best = null;
		let far = -9;
		for (let i = 0; i < I.length; i += 3) {
			const [a, b, c] = [I[i], I[i + 1], I[i + 2]];
			const ax = p.uv[a * 2] - u;
			const ay = p.uv[a * 2 + 1] - v;
			const bx = p.uv[b * 2] - u;
			const by = p.uv[b * 2 + 1] - v;
			const cx = p.uv[c * 2] - u;
			const cy = p.uv[c * 2 + 1] - v;
			const x = bx * cy - cx * by;
			const y = cx * ay - ax * cy;
			const z = ax * by - bx * ay;
			const t = x + y + z;
			if (!t) continue;
			const m = Math.min(x / t, y / t, z / t);
			if (m > far) {
				far = m;
				best = [
					[a, x / t],
					[b, y / t],
					[c, z / t],
				];
			}
			if (m >= -1e-6) break;
		}
		return best;
	};
	const tri = p => K.hero().av.B.prims.find(q => q.name === p.name && q.n === p.n)?.idx || [];
	const mm = ([p, w], c) => w.reduce((s, [i, k]) => s + p.pos[i * 3 + c] * k, 0) * 1000;
	// Where a place is on the figure, in the world
	const world = ([p, w]) => {
		const m = meshes(/./).find(
			q =>
				q.name === p.name &&
				!K.hero().peek.includes(q) &&
				(q.geometry.attributes.position.count >= 300 || p.n < 300 || !/SKIN/.test(p.name)),
		);
		const o = new THREE.Vector3();
		if (!m) return null;
		for (const [i, k] of w) o.addScaledVector(m.getVertexPosition(i, V), k);
		return o.applyMatrix4(m.matrixWorld);
	};
	// Directions of the head and the size of one mm on it, from its own two eyes
	function frame() {
		const a = world(spots[1].eye?.in || spots[1].mouth.out);
		const b = world(spots[-1].eye?.in || spots[-1].mouth.out);
		const c = world(spots[1].mouth?.mid || spots[1].eye.low);
		if (!a || !b || !c) return null;
		const x = a.clone().sub(b);
		const ref = spots[1].eye
			? Math.abs(mm(spots[1].eye.in, 0) - mm(spots[-1].eye.in, 0))
			: Math.abs(mm(spots[1].mouth.out, 0) - mm(spots[-1].mouth.out, 0));
		const k = x.length() / ref;
		x.normalize();
		const m = a.clone().add(b).multiplyScalar(0.5);
		const y = m.clone().sub(c);
		y.addScaledVector(x, -y.dot(x)).normalize();
		if (!spots[1].eye) y.set(0, 1, 0);
		const e = spots[1].eye?.in;
		const o = spots[1].mouth?.mid;
		const h = e && o ? Math.abs(mm(e, 1) - mm(o, 1)) : 0;
		const ky = h ? Math.abs(m.clone().sub(c).dot(y)) / h : k;
		return { x, y, k, ky, m };
	}
	const px = p => {
		V.copy(p).project(K.cam());
		return [((V.x + 1) / 2) * stage.clientWidth, ((1 - V.y) / 2) * stage.clientHeight];
	};
	const spotAt = (k, s, f) => {
		const q = spots?.[s]?.[group]?.[k];
		if (!q) return null;
		const p = world(q);
		if (p && q[2]) p.addScaledVector(f.x, q[2][0] * s * f.k).addScaledVector(f.y, q[2][1] * f.ky);
		return p;
	};

	const css = document.createElement('style');
	css.textContent =
		'#handles .faceh{width:44px;height:44px;margin:-22px 0 0 -22px;left:0;top:0;padding:0;background:none;border:0;touch-action:none;position:absolute}#handles .faceh::after{content:none}#handles .faceh i{position:absolute;inset:13px;border-radius:50%;background:var(--hot);box-shadow:0 0 0 3px #101116;pointer-events:none}#handles .faceh.soft i{background:var(--ink)}#handles .faceh.square i{border-radius:5px}#handles .faceh.on i{inset:9px}.facehead{gap:6px}.facehead h2{font-size:20px;white-space:nowrap}.facehead button{padding:0 10px;white-space:nowrap}.srow .tiles{display:flex;overflow-x:auto;gap:8px;scrollbar-width:none}.srow .tiles>*{flex:0 0 84px}';
	document.head.append(css);
	const H = Array.from({ length: 5 }, (_, i) => {
		const b = el('button', { class: 'faceh', hidden: true }, el('i'));
		b.onpointerdown = down;
		b.onpointermove = move;
		b.onpointerup = b.onpointercancel = up;
		tips.name(b, () => nameOf(b), free);
		b.onkeydown = e => {
			const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
			if (!d || !b._k) return;
			e.preventDefault();
			e.stopPropagation();
			const a = axes(b._k);
			const far = right();
			const w = VAL(b._k);
			if (a[0] !== null && d[0]) write(group, w, a[0], read(group, w, a[0], far) + d[0] * side * 0.06, far);
			if (a[1] !== null && d[1]) write(group, w, a[1], read(group, w, a[1], far) + d[1] * 0.06, far);
			save();
		};
		box.append(b);
		return b;
	});
	// The camera is tied to a place on the head, chosen once for each part and side
	let hold0 = null;
	let holdKey = '';
	let holdT = 0;
	const PLACE = new THREE.Vector3();
	function follow(h, f) {
		const head = h.av.bones[Object.keys(h.av.bones).find(n => /C_Head$/.test(n))];
		if (whole || !head) {
			view.look = null;
			view.lock = false;
			holdKey = '';
			return;
		}
		const key = [group, side, S.cfg.body, S.cfg.kind].join();
		if (key !== holdKey && !drag) {
			const e = spots[side]?.eye;
			const m = spots[1].mouth?.mid;
			const L =
				group === 'mouth' || group === 'face'
					? m && [world(m)]
					: group === 'brow'
						? [spotAt('top', side, f)]
						: e && [world(e.in), world(e.out)];
			if (!L || L.some(p => !p)) return;
			const p = L.reduce((a, q) => a.add(q), new THREE.Vector3())
				.divideScalar(L.length)
				.addScaledVector(f.y, (group === 'brow' ? -14 : group === 'face' ? 28 : 0) * f.ky);
			hold0 = head.worldToLocal(p);
			holdKey = key;
			holdT = performance.now() + 900;
		}
		if (!hold0) return;
		view.look = () => {
			const h = K.hero();
			const b = h?.av?.bones && h.av.bones[Object.keys(h.av.bones).find(n => /C_Head$/.test(n))];
			if (!b) return [PLACE.x, PLACE.y];
			b.localToWorld(PLACE.copy(hold0));
			return [PLACE.x, PLACE.y];
		};
		view.lock = performance.now() > holdT;
	}
	// No glances and no blinks while somebody works on the face
	const quiet = () => {
		const l = K.life?.();
		if (!l) return;
		l.goal?.set(0, 0, 0);
		l.lookT = l.eT = 2;
		l.jit = [0, 0];
		l.next = Math.max(l.next || 0, 3);
	};
	// Drawn after every picture of the stage
	function handles() {
		for (const n of ['hroot', 'htip']) $(n).hidden = true;
		const h = on && K.hero();
		if (on) quiet();
		if (!h || !h.av?.B) {
			for (const b of H) b.hidden = true;
			return;
		}
		if (heldBy && heldBy !== h) {
			held = heldBy = null;
			spots = null;
		}
		if (!spots) {
			if (!drag) base = quickFace(h.av.B, now(), group === 'face');
			spots = places();
		}
		veil(group !== 'mouth' && !whole);
		const f = frame();
		if (!f) return;
		follow(h, f);
		DOTS[group].forEach(([k, name], i) => {
			const p = whole ? null : spotAt(k, side, f);
			const b = H[i];
			const q = p && px(p);
			b.hidden = !q;
			if (!q) return;
			b._k = k;
			b._p = q;
			if (b.title !== name) {
				b.title = name;
				b.setAttribute('aria-label', name);
			}
			b.className =
				'faceh' +
				(k === 'iris' || k === 'mid' || (k === 'top' && group === 'brow')
					? ' soft'
					: k === 'at' || k === 'up' || k === 'tip'
						? ' square'
						: '') +
				(drag?.k === k ? ' on' : '');
			b.style.translate = q.map(v => v.toFixed(1) + 'px').join(' ');
		});
		for (let i = DOTS[group].length; i < H.length; i++) H[i].hidden = true;
		lens?.draw();
	}

	const SURE = {
		lash: {
			up: [
				[0, 0],
				[0, 3],
			],
			flick: [
				[6, 0],
				[0, 6],
			],
		},
		brow: {
			in: [
				[9, 0],
				[0, 11],
			],
			top: [
				[9, 0],
				[0, 11],
			],
			out: [
				[9, 0],
				[0, 11],
			],
		},
	};
	function slopes(k, far) {
		const a = axes(k);
		const out = [
			[0, 0],
			[0, 0],
		];
		const sure = SURE[group]?.[k];
		const keep = S.cfg.feat;
		if (sure) return a.map((i, c) => (i === null ? [0, 0] : [sure[c][0] * side, sure[c][1]]));
		a.forEach((i, c) => {
			if (i === null) return;
			const v = read(group, VAL(k), i, far);
			const l = [lim(v - 0.25), lim(v + 0.25)];
			const p = l.map(w => {
				write(group, VAL(k), i, w, far);
				const q = places(quickFace(K.hero().av.B, now(), group === 'face'))[side][group][k];
				S.cfg.feat = keep;
				return [mm(q, 0), mm(q, 1)];
			});
			out[c] = [0, 1].map(j => (p[1][j] - p[0][j]) / (l[1] - l[0]));
		});
		if (group === 'eye' && (k === 'top' || k === 'low')) {
			const e = spots[side].eye;
			out[0] = [side * ALONG * Math.abs(mm(e.out, 0) - mm(e.in, 0)), 0];
			out[1][0] = 0;
		}
		/* up and along are two separate pulls on a lid */ return out;
	}
	function down(e) {
		const h = K.hero();
		if (!h || drag || e.button > 0) return;
		const r = stage.getBoundingClientRect();
		const x = e.clientX - r.left;
		const y = e.clientY - r.top;
		const b = H.filter(q => !q.hidden).reduce((a, q) =>
			Math.hypot(q._p[0] - x, q._p[1] - y) < Math.hypot(a._p[0] - x, a._p[1] - y) ? q : a,
		);
		e.preventDefault();
		this.setPointerCapture(e.pointerId);
		if (lateT) {
			clearTimeout(lateT);
			lateT = 0;
		}
		if (!held || heldBy !== h) {
			held = hold();
			if (!held) return;
			spots = places();
		}
		const f = frame();
		const far = right();
		const p = spotAt(b._k, side, f);
		const o = px(p);
		const u = px(p.clone().addScaledVector(f.x, 5 * f.k));
		const v = px(p.clone().addScaledVector(f.y, 5 * f.ky));
		const a = axes(b._k);
		drag = {
			id: e.pointerId,
			k: b._k,
			far,
			x: e.clientX,
			y: e.clientY,
			o,
			fx: 0,
			fy: 0,
			n: 0,
			A: [
				[(u[0] - o[0]) / 5, (v[0] - o[0]) / 5],
				[(u[1] - o[1]) / 5, (v[1] - o[1]) / 5],
			],
			J: slopes(b._k, far),
			a,
			from: a.map(i => (i === null ? 0 : read(group, VAL(b._k), i, far))),
			moved: false,
			was: copy(S.cfg.feat.pts),
		};
		clearTimeout(stillT);
		if (!((h.want?.eye_close || 0) > 0.03)) view.still = true;
		room.drawing(true);
		if (e.pointerType !== 'mouse') lens?.at(e.clientX, e.clientY);
	}
	function move(e) {
		if (!drag || drag.id !== e.pointerId) return;
		const dx = e.clientX - drag.x;
		const dy = e.clientY - drag.y;
		if (!drag.moved && Math.hypot(dx, dy) < 3) return;
		drag.moved = true;
		if (e.pointerType !== 'mouse') lens?.at(e.clientX, e.clientY);
		drag.tx = dx;
		drag.ty = dy;
		drag.n = 0;
		pull();
	}
	function pull() {
		const dx = drag.tx + drag.fx;
		const dy = drag.ty + drag.fy;
		const [[a, b], [c, d]] = drag.A;
		const t = a * d - b * c || 1;
		const X1 = (d * dx - b * dy) / t;
		const Y1 = (a * dy - c * dx) / t;
		const J = drag.J;
		const lam = 2;
		const aa = J[0][0] ** 2 + J[0][1] ** 2 + lam;
		const ab = J[0][0] * J[1][0] + J[0][1] * J[1][1];
		const bb = J[1][0] ** 2 + J[1][1] ** 2 + lam;
		const p = J[0][0] * X1 + J[0][1] * Y1;
		const q = J[1][0] * X1 + J[1][1] * Y1;
		const g = aa * bb - ab * ab;
		const v = [(bb * p - ab * q) / g, (aa * q - ab * p) / g]; // the two values that bring the dot closest to the finger
		drag.a.forEach((i, n) => {
			if (i !== null) write(group, VAL(drag.k), i, drag.from[n] + v[n], drag.far);
		});
		if (!drag.due)
			drag.due = requestAnimationFrame(() => {
				if (!drag) return;
				drag.due = 0;
				const q = paint();
				if (!q) return;
				spots = places(q);
				// a lid does not give way evenly: look where the dot really went and make up the difference
				const f = frame();
				const p = f && spotAt(drag.k, side, f);
				const at = p && px(p);
				if (!at || drag.n++ > 5) return;
				const room = Math.hypot(drag.tx, drag.ty) * 0.6 + 4;
				const ex = drag.o[0] + drag.tx - at[0];
				const ey = drag.o[1] + drag.ty - at[1];
				if (Math.hypot(ex, ey) < 1) return;
				drag.fx = lim(drag.fx + ex * 0.6, -room, room);
				drag.fy = lim(drag.fy + ey * 0.6, -room, room);
				pull();
			});
	}
	function up(e) {
		if (!drag || drag.id !== e.pointerId) return;
		const d = drag;
		drag = null;
		if (d.due) cancelAnimationFrame(d.due);
		lens?.off();
		room.drawing(false);
		if (d.moved) tips.done('face');
		if (e.type === 'pointercancel') {
			lay(d.was);
			paint();
			spots = null;
			still();
			return;
		}
		if (d.moved) {
			save();
			redraw();
		} else still();
	}

	// the page
	const tidy = g => {
		const all = { ...(S.cfg.feat.pts || {}) };
		if (zero(all[g])) delete all[g];
		lay(all);
	};
	const slide = (t, g, k, i, lo = -1) =>
		PN.range(
			t,
			() => read(g, k, i, right()),
			v => write(g, k, i, v, right()),
			0,
			lo,
			sliding,
		);
	const irisPic = e => {
		const c = el('canvas', { width: 144, height: 144, class: 'pic' });
		const g = c.getContext('2d');
		g.fillStyle = '#f7f4f8';
		g.fillRect(0, 0, 144, 144);
		irisDraw(e, g, 72, 74, 122, 138, 7, 0, 60, 68);
		return c;
	};
	const LOOKS = {
		iris: [
			['', 'Plain', {}],
			['deep', 'Dark above', { dkt: 0.7, lgb: 0.7 }],
			['edge', 'Light edge', { dkt: 0.7, lgb: 0.7, ege: 1 }],
			['night', 'Very dark above', { dkt: 1, lgb: 0.4 }],
			['turn', 'Light above', { dkt: -0.7, lgb: -0.6 }],
		],
		pupil: [
			['none', 'None', { pupil: 'none' }],
			['narrow', 'Narrow', { pupil: 'round', pupw: -0.7, puph: 0.3 }],
			['round', 'Round', { pupil: 'round' }],
			['large', 'Large', { pupil: 'round', pupw: 0.6, puph: 0.6 }],
		],
	};
	const KEYS = { iris: ['dkt', 'lgb', 'ege'], pupil: ['pupw', 'puph'] };
	const looks = w =>
		PN.choices(
			LOOKS[w].map(([k, t, o]) => {
				const e = { ...S.cfg.eyes, pupil: S.cfg.eyes.pupil };
				for (const i of KEYS[w]) delete e[i];
				return [k, t, irisPic({ ...e, ...o })];
			}),
			k => {
				const o = LOOKS[w].find(q => q[0] === k)[2];
				const e = S.cfg.eyes;
				return (
					KEYS[w].every(i => Math.abs((e[i] || 0) - (o[i] || 0)) < 0.02) &&
					(!('pupil' in o) || o.pupil === e.pupil)
				);
			},
			k => {
				const e = S.cfg.eyes;
				for (const i of KEYS[w]) delete e[i];
				Object.assign(e, LOOKS[w].find(q => q[0] === k)[2]);
				K.tint ? K.tint() : show();
				commit();
				redraw();
			},
		);
	const toggle = (t, get, set) =>
		PN.chips(
			[[1, t]],
			() => !!get(),
			() => {
				set(!get());
				redraw();
			},
		); // lit while it is on
	const link = () =>
		group === 'lash' || group === 'face'
			? null
			: toggle(
					{ eye: 'Both eyes the same', brow: 'Both brows the same', mouth: 'Both corners the same' }[group],
					() => linked(group),
					v => {
						const all = { ...(S.cfg.feat.pts || {}) };
						const p = copy(all[group]) || {};
						if (v) delete p.R;
						else {
							const { R, over, rest, mid, at, ...one } = p;
							p.R = copy(one);
						}
						all[group] = p;
						lay(all);
						tidy(group);
						save();
					},
				);
	const flag = (t, g, k) =>
		toggle(
			t,
			() => !!pts(g)[k]?.[0],
			v => {
				const all = { ...(S.cfg.feat.pts || {}) };
				const p = copy(all[g]) || {};
				if (v) p[k] = [1];
				else delete p[k];
				all[g] = p;
				lay(all);
				tidy(g);
				save();
			},
		);
	const back = () => {
		S.cfg.feat = copy(before.feat);
		S.cfg.eyes = copy(before.eyes);
		save();
		redraw();
		toast('Back to how it was. Undo brings your pulls back.');
	};
	const changed = () =>
		before &&
		(JSON.stringify(S.cfg.feat) !== JSON.stringify(before.feat) ||
			JSON.stringify(S.cfg.eyes) !== JSON.stringify(before.eyes));
	function start(g) {
		if (g) group = g;
		const first = !on;
		if (first) {
			before = { feat: copy(S.cfg.feat), eyes: copy(S.cfg.eyes) };
			workPose.on('face');
			view.zone = 'face';
			view.py = 0;
			view.gy = 0;
			view.gp = 0;
			if (group === 'brow' && !S.cfg.brows) S.cfg.brows = 1;
			if (group === 'lash' && !S.cfg.lashes) S.cfg.lashes = 1;
		}
		on = true;
		spots = held = null;
		lens ||= makeLens(stage, $('view'));
		const body = el('div', { class: 'sbody' });
		redraw = () => {
			const y = body.scrollTop;
			const x = body.querySelector('.srow .tiles')?.scrollLeft || 0;
			view.gz = whole ? 1 : NEAR[group] * (small ? 0.9 : 1);
			const kids = [
				PN.chips(
					GROUPS,
					k => group === k,
					k => {
						group = k;
						spots = null;
						whole = false;
						far.setAttribute('aria-pressed', false);
						redraw();
					},
				),
			];
			if (!small) {
				const [key, hide] = READY[group];
				const q = X.features?.eyes?.[S.cfg.feat.eyes];
				const drawn = group === 'eye' && q && (q.dot || q.shut);
				kids.push(
					...[
						drawn && note('These eyes are drawn and have no dots. Pick another shape to pull it.'),
						link(),
					].filter(Boolean),
				);
				kids.push(h3('Start from'), el('div', { class: 'srow' }, PN.feature(key, hide)));
				if (group === 'eye')
					kids.push(
						h3('Iris'),
						looks('iris'),
						slide('Iris size', 'eye', 'iris', 0),
						slide('Iris width', 'eye', 'iris', 3),
						slide('Iris height', 'eye', 'iris', 4),
						h3('Pupil'),
						looks('pupil'),
					);
				if (group === 'lash')
					kids.push(
						slide('Heavier outwards', 'lash', 'up', 1),
						slide('Lower line', 'lash', 'low', 0),
						slide('Lower line inwards', 'lash', 'low', 1),
					);
				if (group === 'brow')
					kids.push(
						slide('Thickness', 'brow', 'w', 0),
						slide('Heavier outwards', 'brow', 'w', 1),
						flag('Show brows over the fringe', 'brow', 'over'),
					);
				if (group === 'face')
					kids.push(
						slide('Fuller cheeks', 'face', 'cheek', 1),
						slide('Lower jaw corner', 'face', 'jaw', 1),
						slide('Chin forward', 'face', 'fwd', 0),
						h3('Outline, from top to bottom'),
						...[
							'Beside the eyes',
							'Under the eyes',
							'Cheeks',
							'Beside the mouth',
							'Jaw',
							'Beside the chin',
						].map((t, i) => slide(t, 'face', 'o', i)),
					);
				if (group === 'mouth') kids.push(flag('Stays neutral at rest', 'mouth', 'rest'));
				const b = ib('undo', 'Back to how it was', back, 'wideb');
				b.disabled = !changed();
				kids.push(b);
			}
			body.replaceChildren(page(...kids));
			body.scrollTop = y;
			const t = body.querySelector('.srow .tiles');
			if (t) t.scrollLeft = x || Math.max(0, (t.querySelector('[aria-pressed=true]')?.offsetLeft || 0) - 90);
		};
		const grip = room.grip();
		room.changed = v => {
			small = v;
			if (on) redraw();
		};
		body.addEventListener('click', e => {
			if (e.target.closest('.srow button')) later();
		});
		const far = el('button', {
			textContent: 'Whole face',
			onclick: () => {
				whole = !whole;
				far.setAttribute('aria-pressed', whole);
				redraw();
			},
		});
		far.setAttribute('aria-pressed', (whole = false));
		go('locks', [
			el(
				'div',
				{},
				grip,
				el(
					'div',
					{ class: 'shead facehead' },
					el('h2', { textContent: 'Shape it' }),
					far,
					el('button', {
						textContent: 'Other side',
						onclick: () => {
							side = -side;
							spots = null;
						},
					}),
					el('button', { class: 'hot', textContent: 'Done', onclick: close }),
				),
			),
			body,
		]);
		redraw();
		room.on('face');
		later();
		if (!tips.knows('face')) {
			workPose.now();
			requestAnimationFrame(() =>
				requestAnimationFrame(() => {
					if (on && !drag) tips.drag('face', () => H.find(b => !b.hidden && b._k === MAIN[group]), free);
				}),
			);
		}
	}
	// A tap on the other eye goes on there
	function tap(x) {
		if (!spots || (group === 'mouth' && linked('mouth'))) return;
		const f = frame();
		const r = stage.getBoundingClientRect();
		if (!f) return;
		const s = x - r.left > px(f.m)[0] ? 1 : -1;
		if (s !== side) {
			side = s;
			spots = null;
		}
	}
	function stop() {
		if (!on) return;
		on = false;
		tips.stop();
		clearTimeout(stillT);
		if (lateT) {
			clearTimeout(lateT);
			lateT = 0;
			show();
		}
		drag = null;
		veil(false);
		held = spots = null;
		workPose.off('face');
		view.still = false;
		view.look = null;
		view.lock = false;
		holdKey = '';
		hold0 = null;
		view.gz = 1;
		lens?.off();
		room.off('face');
		for (const b of H) b.hidden = true;
		small = false;
	}
	return {
		start,
		tap,
		handles,
		stop,
		refresh: () => {
			held = null;
			spots = null;
			redraw();
			later();
		},
		get on() {
			return on;
		},
		get state() {
			return { group, side, dots: H.filter(b => !b.hidden).map(b => ({ k: b._k, at: b._p })) };
		},
	};
}
