// Three dots on the tail people measure out themselves: after the root, in the middle, at the tip
import * as THREE from 'three';
import { walk, bendTo, DOTS } from '../z/owntail.js';
import { makeRoom } from './room.js';
import { workPose } from './workpose.js';
const NAMES = ['Bend the root', 'Bend the middle', 'Bend the tip'];
const NS = 'http://www.w3.org/2000/svg';
const V = new THREE.Vector3();
export function tailDots(K) {
	const { S, view } = K;
	const stage = document.getElementById('stage');
	const box = document.createElement('div');
	const svg = document.createElementNS(NS, 'svg');
	const line = document.createElementNS(NS, 'polyline');
	let on = false;
	let drag = null;
	let was = null;
	let back = null;
	box.id = 'taildots';
	box.hidden = true;
	box.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2';
	svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
	for (const [k, v] of [
		['fill', 'none'],
		['stroke', 'var(--hot)'],
		['stroke-width', 5],
		['stroke-linecap', 'round'],
		['stroke-linejoin', 'round'],
		['stroke-dasharray', '2 11'],
	])
		line.setAttribute(k, v);
	svg.append(line);
	box.append(svg);
	const dots = NAMES.map(n => {
		const b = document.createElement('button');
		const i = document.createElement('i');
		b.setAttribute('aria-label', n);
		b.style.cssText =
			'position:absolute;left:-24px;top:-24px;width:48px;height:48px;min-height:0;padding:0;background:none;pointer-events:auto;touch-action:none';
		i.style.cssText =
			'position:absolute;inset:12px;border-radius:50%;background:var(--hot);box-shadow:0 0 0 3px #101116;pointer-events:none';
		b.append(i);
		box.append(b);
		return b;
	});
	if (getComputedStyle(stage).position === 'static') stage.style.position = 'relative';
	stage.append(box);
	const css = document.createElement('style');
	css.textContent = '.bending .side{visibility:hidden}';
	document.head.append(css);
	const done = document.createElement('button');
	done.textContent = 'Done';
	done.className = 'hot';
	done.style.cssText =
		'position:absolute;left:50%;translate:-50% 0;top:64px;min-height:44px;padding:0 22px;border-radius:12px;pointer-events:auto';
	done.onclick = () => stop();
	box.append(done);
	const room = (K.room ||= makeRoom({ view, size: () => K.size() }));
	const px = p => {
		V.copy(p).project(K.cam());
		return [((V.x + 1) / 2) * stage.clientWidth, ((1 - V.y) / 2) * stage.clientHeight, V.z];
	};
	const under = (x, y, z) => {
		const r = stage.getBoundingClientRect();
		return new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, z).unproject(
			K.cam(),
		);
	};
	// the joint of the real tail that lies nearest to each corner of its line
	const own = () => S.cfg.tail?.s === 'own' && K.hero()?.av.list.some(p => p.key === 'tail');
	const joints = h => {
		const J = h.av.B.J;
		const P = walk(J, S.cfg.tail.o);
		const L = h.av.list.find(p => p.key === 'tail').addBones;
		return DOTS.map(
			c =>
				L.reduce((a, b) =>
					Math.hypot(...b.at.map((v, e) => v - P[c][e])) < Math.hypot(...a.at.map((v, e) => v - P[c][e]))
						? b
						: a,
				).id,
		);
	};
	const hips = h => h.av.bones.J_Bip_C_Hips;
	const turn = h => {
		const q = new THREE.Quaternion();
		const s = new THREE.Vector3();
		hips(h).updateWorldMatrix(true, false);
		const m = hips(h).matrixWorld.clone();
		const i = h.av.skel.bones.indexOf(hips(h));
		if (i >= 0) m.multiply(h.av.skel.boneInverses[i]);
		m.decompose(new THREE.Vector3(), q, s);
		return { q, k: s.x || 1 };
	};
	function frame() {
		if (!on) return;
		const h = K.hero();
		if (!own()) {
			if (S.cfg.tail?.s !== 'own') return stop();
		} else if (!drag) {
			if (was !== h) {
				was = h;
				h.dotJoints = joints(h);
			}
			h.dotJoints.forEach((id, k) => {
				const b = h.av.bones[id];
				if (!b) return;
				b.updateWorldMatrix(true, false);
				const p = px(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
				dots[k].style.translate = `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`;
			});
		}
		requestAnimationFrame(frame);
	}
	dots.forEach((b, k) => {
		b.onpointerdown = e => {
			const h = K.hero();
			if (!own() || !h.dotJoints) return;
			e.preventDefault();
			try {
				b.setPointerCapture(e.pointerId);
			} catch {}
			const at = h.dotJoints.map(id => new THREE.Vector3().setFromMatrixPosition(h.av.bones[id].matrixWorld));
			const z = px(at[k])[2];
			const J = h.av.B.J;
			drag = {
				k,
				z,
				J,
				at,
				o: { ...S.cfg.tail.o },
				P: walk(J, S.cfg.tail.o),
				t: turn(h),
				p0: under(e.clientX, e.clientY, z),
				now: null,
			};
			room.drawing(true);
		};
		b.onpointermove = e => {
			if (!drag || drag.k !== k) return;
			const d = under(e.clientX, e.clientY, drag.z).sub(drag.p0);
			const l = d.clone().applyQuaternion(drag.t.q.clone().invert()).divideScalar(drag.t.k);
			const c = drag.P[DOTS[k]];
			drag.now = bendTo(drag.J, drag.o, k, [c[0] + l.x, c[1] + l.y, c[2] + l.z]);
			const Q = walk(drag.J, drag.now);
			const W = i =>
				new THREE.Vector3(...Q[i].map((v, a) => v - drag.P[DOTS[k]][a]))
					.multiplyScalar(drag.t.k)
					.applyQuaternion(drag.t.q)
					.add(drag.at[k]);
			line.setAttribute(
				'points',
				new THREE.CatmullRomCurve3(Q.map((_, i) => W(i)))
					.getPoints(28)
					.map(p =>
						px(p)
							.slice(0, 2)
							.map(v => v.toFixed(1))
							.join(','),
					)
					.join(' '),
			);
			DOTS.forEach((c, i) => {
				const p = px(W(c));
				dots[i].style.translate = `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`;
			});
		};
		b.onpointerup = b.onpointercancel = e => {
			if (!drag || drag.k !== k) return;
			const n = drag.now;
			drag = null;
			line.setAttribute('points', '');
			room.drawing(false);
			if (n && e.type === 'pointerup') {
				S.cfg.tail.o = n;
				K.show();
				K.commit();
			}
		};
	});
	function start() {
		if (on || !own()) return false;
		on = true;
		was = null;
		box.hidden = false;
		back = { gy: view.gy, zone: view.zone, gz: view.gz };
		view.zone = 'legs';
		view.gz = Math.min(
			2.8,
			Math.max(
				1.1,
				3.1 *
					Math.max(
						...walk(K.hero().av.B.J, S.cfg.tail.o).map(p => Math.abs(p[0]) * 0.9 + Math.abs(p[2]) * 0.43),
					),
			),
		);
		/* as far away as this tail needs */ view.gy =
			2.7 + Math.round(((view.yaw ?? view.gy) - 2.7) / 6.2832) * 6.2832;
		K.calm?.(true);
		document.documentElement.classList.add('bending');
		workPose.on('tail');
		room.on('tail');
		requestAnimationFrame(frame);
		return true;
	}
	function stop() {
		if (!on) return;
		on = false;
		drag = null;
		box.hidden = true;
		line.setAttribute('points', '');
		document.documentElement.classList.remove('bending');
		workPose.off('tail');
		if (back) {
			view.gy = back.gy;
			view.zone = back.zone;
			view.gz = back.gz ?? 1;
			back = null;
		}
		room.off('tail');
		K.calm?.(false);
	}
	return {
		start,
		stop,
		get on() {
			return on;
		},
	};
}
