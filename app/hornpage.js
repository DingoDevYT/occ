// Three dots on the horns or ears people measure out themselves, the same way as app/tailpage.js
import * as THREE from 'three';
import { hornLine, bendHorn, HORNDOTS } from '../z/ownhorn.js';
import { earLine, bendEar, EARDOTS } from '../z/ownear.js';
import { hatLine, bendHat, hatOutline, HATDOTS, HATNAMES } from '../z/ownhat.js';
import { HC, CREATURE } from '../z/creature.js';
import { worn, handle } from '../z/sides.js';
import { makeRoom } from './room.js';
import { workPose } from './workpose.js';
const KIND = {
	horns: { line: hornLine, bend: bendHorn, dots: HORNDOTS, n: 'horn' },
	ears: { line: q => earLine(q), bend: bendEar, dots: EARDOTS, n: 'ear' },
	hat: {
		line: hatLine,
		bend: bendHat,
		dots: HATDOTS,
		n: 'hat',
		names: HATNAMES,
		outline: hatOutline,
		raw: 1,
	},

	earspull: {
		on: 'ears',
		group: 'ears',
		n: 'ear',
		keys: [
			[
				['pos', 1],
				['fore', 1],
				['lift', 6],
			],
			[
				['tilt', 1],
				['pitch', 1],
				['size', 0.5],
			],
		],
		names: ['Move the ear', 'Turn and size the ear'],
	},
	hornspull: {
		on: 'horns',
		group: 'horns',
		n: 'horn',
		keys: [
			[
				['pos', 1],
				['high', 1],
				['lift', 6],
			],
			[
				['spread', 1],
				['tilt', 1],
				['size', 0.5],
			],
		],
		names: ['Move the horn', 'Turn and size the horn'],
	},
};
const NS = 'http://www.w3.org/2000/svg';
const V = new THREE.Vector3();
export function pullDots(K, kind) {
	const { on: slot, group, keys, names, n: what } = KIND[kind];
	const { S, view } = K;
	const stage = document.getElementById('stage');
	const box = document.createElement('div');
	const svg = document.createElementNS(NS, 'svg');
	const line = document.createElementNS(NS, 'polyline');
	let on = false;
	let drag = null;
	let back = null;
	let keep = null;
	let tick = 0;
	let single = false;
	box.id = what + 'pull';
	box.hidden = true;
	box.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2';
	svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
	for (const [k, v] of [
		['fill', 'none'],
		['stroke', 'var(--hot)'],
		['stroke-width', 5],
		['stroke-linecap', 'round'],
		['stroke-dasharray', '2 11'],
	])
		line.setAttribute(k, v);
	svg.append(line);
	box.append(svg);
	// left root, left tip, right root, right tip
	const dots = [0, 1, 2, 3].map(i => {
		const b = document.createElement('button');
		const d = document.createElement('i');
		b.setAttribute('aria-label', names[i % 2] + (i > 1 ? ', right' : ', left'));
		b.style.cssText =
			'position:absolute;left:-24px;top:-24px;width:48px;height:48px;min-height:0;padding:0;background:none;pointer-events:auto;touch-action:none';
		d.style.cssText =
			'position:absolute;inset:' +
			(i % 2 ? 12 : 14) +
			'px;border-radius:' +
			(i % 2 ? '50%' : '6px') +
			';background:var(--hot);box-shadow:0 0 0 3px #101116;pointer-events:none';
		b.append(d);
		box.append(b);
		return b;
	});
	stage.append(box);
	const bar = document.createElement('div');
	bar.style.cssText =
		'position:absolute;left:50%;translate:-50% 0;bottom:14px;display:flex;gap:8px;pointer-events:auto';
	const btn = (t, fn, hot) => {
		const b = document.createElement('button');
		b.textContent = t;
		if (hot) b.className = 'hot';
		b.style.cssText =
			'min-height:44px;padding:0 18px;border-radius:12px;white-space:nowrap' +
			(hot ? '' : ';background:#101116;color:#fff');
		b.onclick = fn;
		bar.append(b);
		return b;
	};
	const sides = btn('Both sides', () => {
		single = !single;
		label();
	});
	const label = () => {
		sides.textContent = single ? 'Each side alone' : 'Both sides';
		sides.setAttribute('aria-pressed', single);
	};
	btn('Done', () => stop(), 1);
	box.append(bar);
	const room = (K.room ||= makeRoom({ view, size: () => K.size() }));
	const px = p => {
		V.copy(p).project(K.cam());
		return [((V.x + 1) / 2) * stage.clientWidth, ((1 - V.y) / 2) * stage.clientHeight, V.z];
	};
	const entryOf = sd => worn(S.cfg, slot, S.cfg[slot].R ? sd : '');
	const spots = (sd, o) => {
		const h = K.hero();
		const e = entryOf(sd);
		if (!h || !e || e.s === 'none' || e.s === 'own') return null;
		let q;
		try {
			q = CREATURE[group][e.s](h.av.B.J, { ...(o || e.o), spots: 1 }).spots;
		} catch {
			return null;
		}
		return q && (sd === 'R' ? q.map(p => [-p[0], p[1], p[2]]) : q);
	};
	const parts = h => h.av.list.filter(p => p.key === slot && p.n);

	const seat = h => {
		const P = parts(h);
		if (!P.length) return null;
		let n = 0;
		const m = [0, 0, 0];
		const M = [0, 0, 0];
		for (const p of P) {
			for (let i = 0; i < p.n * 3; i++) {
				m[i % 3] += p.rest[i];
				M[i % 3] += p.pos[i];
			}
			n += p.n;
		}
		for (let c = 0; c < 3; c++) {
			m[c] /= n;
			M[c] /= n;
		}
		const k = [0, 1, 2].map(c => {
			let a = 0;
			let b = 0;
			for (const p of P)
				for (let i = c; i < p.n * 3; i += 3) {
					a += (p.rest[i] - m[c]) ** 2;
					b += (p.rest[i] - m[c]) * (p.pos[i] - M[c]);
				}
			return a > 1e-9 ? b / a : 1;
		});
		const b = h.av.bones.J_Bip_C_Head;
		const w = b.matrixWorld.clone().multiply(h.av.skel.boneInverses[h.av.skel.bones.indexOf(b)]);
		return q => new THREE.Vector3(...[0, 1, 2].map(e => M[e] + (q[e] - m[e]) * k[e])).applyMatrix4(w);
	};
	const limits = Object.fromEntries(
		(K.optsOf?.(slot) || []).filter(o => o.t === 'rng').map(o => [o.k, o.far || [o.lo ?? -1, 1]]),
	);
	const clampTo = (k, v) => {
		const [a, b] = limits[k] || [-1, 1];
		return Math.min(b, Math.max(a, v));
	};
	// the settings that bring the dot under the finger, as near as they can to what they were
	const solve = (d, x, y) => {
		const K1 = keys[d.i % 2];
		const start = K1.map(([k]) => d.o[k] || 0);
		const cost = C => {
			const o = { ...d.o };
			K1.forEach(([k], i) => {
				o[k] = C[i];
			});
			const q = spots(d.sd, o);
			if (!q) return 1e9;
			const p = px(d.seat(q[d.i % 2]));
			return (
				(p[0] - x) ** 2 + (p[1] - y) ** 2 + C.reduce((a, v, i) => a + ((v - start[i]) * K1[i][1]) ** 2, 0) * 8
			);
		};
		let B = [...(d.last || start)];
		let best = cost(B);
		for (let step = 0.5; step > 0.008; step *= 0.6)
			for (let turn = 0; turn < 7; turn++) {
				let better = false;
				for (let i = 0; i < K1.length; i++)
					for (const s of [1, -1]) {
						const C = [...B];
						C[i] = clampTo(K1[i][0], B[i] + s * step);
						const m = cost(C);
						if (m < best - 1e-6) {
							best = m;
							B = C;
							better = true;
						}
					}
				if (!better) break;
			}
		d.last = B;
		const o = { ...d.o };
		K1.forEach(([k], i) => {
			o[k] = Math.round(B[i] * 100) / 100;
		});
		return o;
	};
	const show = (b, p) => {
		b.style.translate = p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px';
	};
	const usable = () => {
		const h = K.hero();
		return !!(h && parts(h).length && (spots('L') || spots('R')));
	};
	function frame() {
		if (!on) return;
		const h = K.hero();
		if (keep) {
			if (performance.now() > keep.to) keep = null;
			else Object.assign(view, keep.v);
		}
		if (!(tick++ % 10)) {
			const b = stage.getBoundingClientRect().bottom;
			const t = ['tabs', 'slots', 'body', 'dock']
				.map(i => document.getElementById(i)?.getBoundingClientRect())
				.filter(q => q && q.height > 2)
				.reduce((m, q) => Math.min(m, q.top), b);
			bar.style.bottom = Math.round(Math.max(0, b - t) + 14) + 'px';
		}
		if (!S.cfg[slot] || (/^(none|own)$/.test(S.cfg[slot].s) && !S.cfg[slot].R)) return stop();
		if (!drag && h) {
			const s = seat(h);
			for (const [j, sd] of [
				[0, 'L'],
				[2, 'R'],
			]) {
				const q = s && spots(sd);
				const side = S.cfg[slot].R ? '' : S.cfg[slot].o.side;
				const hid = !q || side === (sd === 'L' ? 'right' : 'left');
				dots[j].hidden = dots[j + 1].hidden = hid;
				if (!hid) {
					show(dots[j], px(s(q[0])));
					show(dots[j + 1], px(s(q[1])));
				}
			}
		}
		requestAnimationFrame(frame);
	}
	dots.forEach((b, i) => {
		b.onpointerdown = e => {
			const h = K.hero();
			if (!h || !usable()) return;
			e.preventDefault();
			try {
				b.setPointerCapture(e.pointerId);
			} catch {}
			const s = seat(h);
			const R0 = stage.getBoundingClientRect();
			const at = k => {
				const q = spots(k > 1 ? 'R' : 'L');
				if (!q || dots[k].hidden) return 1e9;
				const p = px(s(q[k % 2]));
				return Math.hypot(p[0] - e.clientX + R0.left, p[1] - e.clientY + R0.top);
			};
			const k = [0, 1, 2, 3].reduce((m, q) => (at(q) < at(m) ? q : m), i);
			const sd = k > 1 ? 'R' : 'L';
			const q = spots(sd);
			const p = px(s(q[k % 2]));
			drag = {
				i: k,
				by: i,
				sd,
				seat: s,
				o: { ...entryOf(sd).o },
				dx: p[0] - e.clientX,
				dy: p[1] - e.clientY,
				now: null,
				last: null,
			};
			delete drag.o.side;
			room.drawing(true);
		};
		b.onpointermove = e => {
			if (!drag || drag.by !== i) return;
			drag.now = solve(drag, e.clientX + drag.dx, e.clientY + drag.dy);
			const q = spots(drag.sd, drag.now);
			if (!q) return;
			const j = drag.sd === 'R' ? 2 : 0;
			const A = px(drag.seat(q[0]));
			const B = px(drag.seat(q[1]));
			show(dots[j], A);
			show(dots[j + 1], B);
			line.setAttribute(
				'points',
				[A, B]
					.map(p =>
						p
							.slice(0, 2)
							.map(v => v.toFixed(1))
							.join(','),
					)
					.join(' '),
			);
			if (!single && !S.cfg[slot].R) {
				const m = q.map(p => px(drag.seat([-p[0], p[1], p[2]])));
				const o = 2 - j;
				show(dots[o], m[0]);
				show(dots[o + 1], m[1]);
			}
		};
		b.onpointerup = b.onpointercancel = e => {
			if (!drag || drag.by !== i) return;
			const n = drag.now;
			const d = drag;
			drag = null;
			line.setAttribute('points', '');
			room.drawing(false);
			if (!n || e.type !== 'pointerup') return;
			const keysNow = keys[d.i % 2].map(q => q[0]);
			if (single || S.cfg[slot].R) {
				const h = handle(S.cfg, slot, d.sd);
				for (const k of keysNow) h.o[k] = n[k];
			} else for (const k of keysNow) S.cfg[slot].o[k] = n[k];
			keep = { to: performance.now() + 1500, v: { gy: view.gy, zone: view.zone, gz: view.gz } };
			K.show();
			K.commit();
		};
	});
	function start() {
		if (on || !usable()) return false;
		on = true;
		single = !!S.cfg[slot].R;
		label();
		box.hidden = false;
		back = { gy: view.gy, zone: view.zone, gz: view.gz };
		view.zone = 'head';
		view.gz = 0.85 + 0.22 * Math.max(0, S.cfg[slot].o.size || 0);
		view.gy = 0.12 + Math.round(((view.yaw ?? view.gy) - 0.12) / 6.2832) * 6.2832;
		K.calm?.(true);
		document.documentElement.classList.add('bending');
		workPose.on(kind);
		room.on(kind);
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
		workPose.off(kind);
		if (back) {
			view.gy = back.gy;
			view.zone = back.zone;
			view.gz = back.gz ?? 1;
			back = null;
		}
		room.off(kind);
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
export function headDots(K, slot) {
	const { line: line0, bend: bend0, dots: AT, n: what, names, outline, raw } = KIND[slot];
	const lineOf = o => line0(o, K.hero());
	const bend = (o, k, to) => bend0(o, k, to, K.hero(), p => px(drag.s.out(p)));
	const NAMES = names || ['root', 'middle', 'tip'].map(n => `Bend the ${n} of the ${what}`);
	const { S, view } = K;
	const stage = document.getElementById('stage');
	const box = document.createElement('div');
	const svg = document.createElementNS(NS, 'svg');
	const line = document.createElementNS(NS, 'polyline');
	let on = false;
	let drag = null;
	let back = null;
	let keep = null;
	let tick = 0;
	box.id = what + 'dots';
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
	stage.append(box);
	const done = document.createElement('button');
	done.textContent = 'Done';
	done.className = 'hot';
	done.style.cssText =
		'position:absolute;left:50%;translate:-50% 0;bottom:14px;min-height:44px;padding:0 22px;border-radius:12px;pointer-events:auto';
	done.onclick = () => stop();
	box.append(done);
	const css = document.createElement('style');
	css.textContent = '.bending .side{visibility:hidden}';
	document.head.append(css);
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
	const own = () => S.cfg[slot]?.s === 'own' && K.hero()?.av.list.some(p => p.key === slot);
	// from the head of the bare model to the world, and back
	const fitOf = p => {
		const n = p.n;
		const m = [0, 0, 0];
		const M = [0, 0, 0];
		for (let i = 0; i < n * 3; i++) {
			m[i % 3] += p.rest[i] / n;
			M[i % 3] += p.pos[i] / n;
		}
		const k = [0, 1, 2].map(c => {
			let a = 0;
			let b = 0;
			for (let i = c; i < n * 3; i += 3) {
				a += (p.rest[i] - m[c]) ** 2;
				b += (p.rest[i] - m[c]) * (p.pos[i] - M[c]);
			}
			return a > 1e-9 ? b / a : 1;
		});
		return { m, M, k };
	};
	const seat = h => {
		const p = h.av.list.find(q => q.key === slot);
		const F = (h[slot + 'Fit'] ||= fitOf(p));
		const b = h.av.bones.J_Bip_C_Head;
		const i = h.av.skel.bones.indexOf(b);
		b.updateWorldMatrix(true, false);
		const m = b.matrixWorld.clone().multiply(h.av.skel.boneInverses[i]);
		const n = m.clone().invert();
		const c = raw ? [0, 0, 0] : HC(h.av.B.J);
		const s = Math.round(S.cfg[slot].o.one || 0) === -1 ? -1 : 1;
		const one = [s, 1, 1];
		return {
			out: q =>
				new THREE.Vector3(
					...[0, 1, 2].map(e => F.M[e] + (c[e] + q[e] * one[e] - F.m[e]) * F.k[e]),
				).applyMatrix4(m),
			into: v => {
				const q = v.clone().applyMatrix4(n).toArray();
				return [0, 1, 2].map(e => ((q[e] - F.M[e]) / F.k[e] + F.m[e] - c[e]) * one[e]);
			},
		};
	};
	const show = (b, p) => {
		b.style.translate = `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`;
	};
	function frame() {
		if (!on) return;
		const h = K.hero();
		if (keep) {
			if (performance.now() > keep.to) keep = null;
			else Object.assign(view, keep.v);
		}
		if (!(tick++ % 10)) {
			const b = stage.getBoundingClientRect().bottom;
			const t = ['tabs', 'slots', 'body', 'dock']
				.map(i => document.getElementById(i)?.getBoundingClientRect())
				.filter(q => q && q.height > 2)
				.reduce((m, q) => Math.min(m, q.top), b);
			done.style.bottom = Math.round(Math.max(0, b - t) + 14) + 'px';
		}
		if (S.cfg[slot]?.s !== 'own') return stop();
		if (own() && !drag) {
			const s = seat(h);
			const P = lineOf(S.cfg[slot].o);
			AT.forEach((c, k) => show(dots[k], px(s.out(P[c]))));
		}
		requestAnimationFrame(frame);
	}
	dots.forEach((b, k) => {
		b.onpointerdown = e => {
			const h = K.hero();
			if (!own()) return;
			e.preventDefault();
			try {
				b.setPointerCapture(e.pointerId);
			} catch {}
			const s = seat(h);
			const o = { ...S.cfg[slot].o };
			const R0 = stage.getBoundingClientRect();
			const all = lineOf(o);
			const off = i => {
				const p = px(s.out(all[AT[i]]));
				return Math.hypot(p[0] - e.clientX + R0.left, p[1] - e.clientY + R0.top);
			};
			const k1 = AT.reduce((m, _, i) => (off(i) < off(m) ? i : m), k);
			const at = s.out(all[AT[k1]]);
			const z = px(at)[2];
			drag = { k: k1, by: k, s, o, z, at, p0: under(e.clientX, e.clientY, z), now: null };
			room.drawing(true);
		};
		b.onpointermove = e => {
			if (!drag || drag.by !== k) return;
			const to = drag.at
				.clone()
				.add(under(e.clientX, e.clientY, drag.z))
				.sub(drag.p0);
			drag.now = bend(drag.o, drag.k, drag.s.into(to));
			const Q = lineOf(drag.now).map(p => drag.s.out(p));
			line.setAttribute(
				'points',
				(outline
					? outline(drag.now, K.hero()).map(p => drag.s.out(p))
					: new THREE.CatmullRomCurve3(Q).getPoints(24)
				)
					.map(p =>
						px(p)
							.slice(0, 2)
							.map(v => v.toFixed(1))
							.join(','),
					)
					.join(' '),
			);
			AT.forEach((c, i) => show(dots[i], px(Q[c])));
		};
		b.onpointerup = b.onpointercancel = e => {
			if (!drag || drag.by !== k) return;
			const n = drag.now;
			drag = null;
			line.setAttribute('points', '');
			room.drawing(false);
			if (n && e.type === 'pointerup') {
				S.cfg[slot].o = n;
				const h = K.hero();
				if (h) delete h[slot + 'Fit'];
				keep = { to: performance.now() + 1500, v: { gy: view.gy, zone: view.zone, gz: view.gz } };
				K.show();
				K.commit();
			}
		};
	});
	function start() {
		if (on || !own()) return false;
		on = true;
		box.hidden = false;
		back = { gy: view.gy, zone: view.zone, gz: view.gz };
		view.zone = 'head';
		view.gz = raw
			? 0.78 + 0.62 * Math.min(1, S.cfg[slot].o.hgt || 0)
			: Math.min(
					1.9,
					Math.max(
						0.85,
						3 * Math.max(...lineOf(S.cfg[slot].o).map(p => Math.max(p[1], Math.abs(p[0]) * 0.9))),
					),
				);
		{
			const y = raw ? 0.42 : 0.25;
			view.gy = y + Math.round(((view.yaw ?? view.gy) - y) / 6.2832) * 6.2832;
		}
		K.calm?.(true);
		document.documentElement.classList.add('bending');
		workPose.on(slot);
		room.on(slot);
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
		workPose.off(slot);
		if (back) {
			view.gy = back.gy;
			view.zone = back.zone;
			view.gz = back.gz ?? 1;
			back = null;
		}
		room.off(slot);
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
