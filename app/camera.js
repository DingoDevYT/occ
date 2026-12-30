// Framing and touch: how much room a character really takes up, where the camera goes for each part, and what a tap landed on
import * as THREE from 'three';
import { H } from '../z/avatar.js';
const V = new THREE.Vector3();
const FAR = /^(wings|tail|tailbelt|extras|cape|back)$/;
const LOW =
	/^(body|legs|shoes|socks|limbs|limbfur|legstrap|legwear|mechleg|waistlay|overskirt2?|belt|apron)$/;

// Points spread over everything drawn, as [part, height, distance from the middle], in world size
export function measure(hero) {
	const P = [];
	const hh = hero.av.J[H('C_Head')][1] * hero.group.scale.y;
	let crown = hh * 1.12;
	let top = 0;
	const mid = { eye: [9, -9, 9, -9], mouth: [9, -9, 9, -9] };

	const M = hero.av.skel;
	const B = (M.update(), M.boneMatrices);
	const skin = (g, i) => {
		const p = g.attributes.position.array;
		const si = g.attributes.skinIndex.array;
		const sw = g.attributes.skinWeight.array;
		const x = p[i * 3];
		const y = p[i * 3 + 1];
		const z = p[i * 3 + 2];
		V.set(0, 0, 0);
		for (let e = i * 4; e < i * 4 + 4; e++) {
			const w = sw[e];
			if (!w) continue;
			const b = si[e] * 16;
			V.x += w * (B[b] * x + B[b + 4] * y + B[b + 8] * z + B[b + 12]);
			V.y += w * (B[b + 1] * x + B[b + 5] * y + B[b + 9] * z + B[b + 13]);
			V.z += w * (B[b + 2] * x + B[b + 6] * y + B[b + 10] * z + B[b + 14]);
		}
	};
	for (const m of hero.meshes) {
		if (m.renderOrder === 9 || m.visible === false) continue;
		const I = m.geometry.index.array;
		const n = I.length;
		const key = m.userData.key;
		const plain = m.skeleton === M && !m.geometry.morphAttributes.position && m.geometry.attributes.skinIndex;
		const step = Math.max(1, Math.floor(n / (key === 'body' ? 260 : 420)));
		for (let i = 0; i < n; i += step) {
			if (plain) skin(m.geometry, I[i]);
			else {
				m.getVertexPosition(I[i], V);
				V.applyMatrix4(m.matrixWorld);
			}
			if (!Number.isFinite(V.y)) continue;
			P.push([key, V.y, Math.hypot(V.x, V.z)]);
			if (key === 'body' && V.y > crown) crown = V.y;
			if (V.y > top) top = V.y;
			const f =
				key !== 'body' ? null : /Iris/.test(m.name) ? mid.eye : /FaceMouth/.test(m.name) ? mid.mouth : null;
			if (f) {
				f[0] = Math.min(f[0], V.y);
				f[1] = Math.max(f[1], V.y);
				f[2] = Math.min(f[2], V.x);
				f[3] = Math.max(f[3], V.x);
			}
		}
	}
	const at = ([a, b], d) => (b > a ? (a + b) / 2 : d);
	return {
		P,
		hh,
		crown,
		top,
		eye: at(mid.eye, hh + (crown - hh) * 0.3),
		mouth: at(mid.mouth, hh),
		eyeX: at(mid.eye.slice(2), 0),
		mouthX: at(mid.mouth.slice(2), 0),
	};
}

// Lowest and highest point to show for each part of the page. Whatever sits on the head always counts
const ZONE = {
	full: m => [0, m.top],
	head: m => [m.hh - (m.crown - m.hh) * 0.55, m.top],
	face: m => [m.hh - (m.crown - m.hh) * 0.32, m.crown + (m.crown - m.hh) * 0.1],
	bust: m => [m.hh * 0.66, m.top],
	chest: m => [m.hh * 0.4, m.top],
	legs: m => [0, m.hh * 0.66],
	feet: m => [0, m.hh * 0.25],
};
// box: room left by the buttons, in px { w, h, l, r, t, b }
export function fit(m, zone, box, fov) {
	const u = m.crown - m.hh;
	const CLOSE = {
		eyes: [m.eye + u * 0.02, 0.2, 0.31],
		noses: [m.mouth + (m.eye - m.mouth) * 0.5, 0.16, 0.18],
		mouths: [m.mouth, 0.15, 0.19],
		earside: [m.eye - u * 0.08, 0.26, 0.3],
		heads: [m.eye - u * 0.06, 0.46, 0.42],
		crown: [m.eye + u * 0.16, 1.02, 0.98],
		locks: [m.eye - u * 0.42, 1.5, 1.3],
	}[zone];
	if (CLOSE) {
		const T = Math.tan((fov * Math.PI) / 360);
		const d = Math.max(CLOSE[1] * u, (CLOSE[2] * u * box.h) / box.w) / T + u * 0.5;
		return { y: CLOSE[0], x: /^(mouths|noses)$/.test(zone) ? m.mouthX : m.eyeX, d, lift: 0, side: 0 };
	}
	const [lo, high] = (ZONE[zone] || ZONE.full)(m);
	const T = Math.tan((fov * Math.PI) / 360);
	const full = zone === 'full' || !ZONE[zone];
	let hi = /^(head|bust|chest)$/.test(zone) ? lo : high;
	let r = m.hh * (zone === 'feet' ? 0.12 : 0.1);
	for (const [k, y, q] of m.P) {
		if (y < lo || y > high + 1e-4) continue;
		if (!full && (FAR.test(k) || ((zone === 'legs' || zone === 'feet') && !LOW.test(k)))) continue;
		if (y > hi) hi = y;
		if (zone === 'face') {
			if (k === 'body' && q < m.hh * 0.2 && q > r) r = q;
		} else if (q > r) r = q;
	}
	const uh = Math.max(0.3, (box.h - box.t - box.b) / box.h);
	const uw = Math.max(0.3, (box.w - box.l - box.r) / box.w);
	const d = Math.max((hi - lo) / 2 / (T * uh) + r * 0.25, r / (((T * box.w) / box.h) * uw) + r * 0.25) * 1.03;
	return {
		y: (lo + hi) / 2,
		d,
		lift: ((box.t - box.b) / box.h) * T,
		side: (((box.r - box.l) / box.w) * T * box.w) / box.h,
	};
}

// The box around everything still visible, for pictures of one item on its own
export function bounds(hero, only) {
	const B = new THREE.Box3();
	for (const m of hero.meshes) {
		if (m.renderOrder === 9 || !m.visible) continue;
		const I = m.geometry.index.array;
		const step = Math.max(1, Math.floor(I.length / 1500));
		for (let i = 0; i < I.length; i += step) {
			m.getVertexPosition(I[i], V);
			V.applyMatrix4(m.matrixWorld);
			if (Number.isFinite(V.y) && (!only || only(V))) B.expandByPoint(V);
		}
	}
	return B;
}

// The front-most thing under a point of the screen (x and y from -1 to 1): { key, name, rest } or null
export function touch(hero, cam, x, y) {
	const M = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
	const e = M.elements;
	let best = null;
	let depth = 1e9;
	for (const m of hero.meshes) {
		if (m.renderOrder === 9 || m.visible === false) continue;
		const g = m.geometry;
		const I = g.index.array;
		const p = g.attributes.position.array;
		const si = g.attributes.skinIndex;
		const sw = g.attributes.skinWeight;
		const B = m.skeleton.boneMatrices;
		const n = g.attributes.position.count;
		const S = new Float32Array(n * 3);
		const live = new Uint8Array(n);
		const place = v => {
			live[v] = 1;
			let X = 0;
			let Y = 0;
			let Z = 0;
			const a = p[v * 3];
			const b = p[v * 3 + 1];
			const c = p[v * 3 + 2];
			for (let j = 0; j < 4; j++) {
				const w = sw.getComponent(v, j);
				if (!w) continue;
				const o = si.getComponent(v, j) * 16;
				X += w * (B[o] * a + B[o + 4] * b + B[o + 8] * c + B[o + 12]);
				Y += w * (B[o + 1] * a + B[o + 5] * b + B[o + 9] * c + B[o + 13]);
				Z += w * (B[o + 2] * a + B[o + 6] * b + B[o + 10] * c + B[o + 14]);
			}
			const W = e[3] * X + e[7] * Y + e[11] * Z + e[15];
			S[v * 3] = (e[0] * X + e[4] * Y + e[8] * Z + e[12]) / W;
			S[v * 3 + 1] = (e[1] * X + e[5] * Y + e[9] * Z + e[13]) / W;
			S[v * 3 + 2] = W;
		};
		for (let i = 0; i < I.length; i += 3) {
			const a = I[i];
			const b = I[i + 1];
			const c = I[i + 2];
			if (!live[a]) place(a);
			if (!live[b]) place(b);
			if (!live[c]) place(c);
			const ax = S[a * 3] - x;
			const ay = S[a * 3 + 1] - y;
			const bx = S[b * 3] - x;
			const by = S[b * 3 + 1] - y;
			const cx = S[c * 3] - x;
			const cy = S[c * 3 + 1] - y;
			const u = bx * cy - by * cx;
			const v = cx * ay - cy * ax;
			const w = ax * by - ay * bx;
			if (!((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0))) continue;
			const s = u + v + w;
			if (!s) continue;
			const z = (u * S[a * 3 + 2] + v * S[b * 3 + 2] + w * S[c * 3 + 2]) / s;
			if (z > 0 && z < depth) {
				depth = z;
				const R = g.attributes.aRest;
				const mid = f => (u * R[f](a) + v * R[f](b) + w * R[f](c)) / s;
				best = {
					key: m.userData.key,
					name: m.name,
					rest: R ? [mid('getX'), mid('getY'), mid('getZ')] : [0, 0, 0],
				};
			}
		}
	}
	return best;
}
