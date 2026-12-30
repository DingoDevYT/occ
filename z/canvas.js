import * as THREE from 'three';
const pool = new Map();
const lit = new Set();
export function take(w, h = w) {
	const c = pool.get(w + 'x' + h)?.pop();
	if (c) {
		c.width = w;
		return c;
	}
	const n = document.createElement('canvas');
	n.width = w;
	n.height = h;
	return n;
} // setting the width also clears it
export function give(c) {
	if (!c?.getContext || !c.width) return;
	const k = c.width + 'x' + c.height;
	const l = pool.get(k) || pool.set(k, []).get(k);
	if (l.includes(c)) return;
	if (l.length < 3 && c.width * c.height < 2.2e6) l.push(c);
	else c.width = c.height = 0;
} // very large ones are let go at once

const pixels = c => {
	try {
		const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
		give(c);
		return d;
	} catch {
		return c;
	}
};
export function lend(again, set, still) {
	let out = null;
	let size = null;
	const t = new THREE.Texture();
	Object.defineProperty(t.source, 'data', {
		get: () => size || (out ||= still ? pixels(again()) : again()),
		set: v => {
			size = v;
		},
	});
	t.needsUpdate = true;
	set?.(t);
	t.userData.again = again;
	t.onUpdate = () => {
		if (!out) return;
		size = { width: out.width, height: out.height };
		give(out);
		out = null;
		lit.add(t);
	};
	t.userData.redraw = () => {
		size = null;
		t.needsUpdate = true;
		lit.delete(t);
	};
	t.addEventListener('dispose', () => {
		lit.delete(t);
		if (out) give(out);
		out = null;
		size = null;
		t.userData.dead = 1;
	});
	return t;
}
// The same texture with a canvas of its own, for writing a file
export const whole = t => {
	if (!t?.userData?.again) return t;
	const q = new THREE.CanvasTexture(t.userData.again());
	for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'premultiplyAlpha', 'anisotropy']) q[k] = t[k];
	return q;
};
// Keeps the last few textures made by make()
const bin = new Map();
const sweep = now => {
	for (const [t, at] of bin)
		if (t.userData.worn) bin.delete(t);
		else if (now - at > 15e3) {
			bin.delete(t);
			t.dispose();
		}
};
export function shelf(most) {
	const m = new Map();
	return (key, make) => {
		const now = performance.now();
		sweep(now);
		let t = m.get(key);
		if (t) m.delete(key);
		else t = make();
		m.set(key, t);
		if (m.size > most) {
			const [k, old] = m.entries().next().value;
			const u = old.userData;
			m.delete(k);
			u.loose = 1;
			if (u.worn === undefined) bin.set(old, now);
			else if (!u.worn) old.dispose();
		}
		return t;
	};
}
// Notes which shared textures a character wears now
export function wear(hero, gone) {
	const now = new Set();
	const old = hero.worn || new Set();
	if (!gone)
		for (const m of hero.meshes) {
			const u = m.material.userData.u;
			for (const t of [m.material.map, u?.tDecal?.value, u?.tDetail?.value])
				if (t?.userData?.again) now.add(t);
		}
	for (const t of now)
		if (t.userData.dead) {
			t.userData.dead = 0;
			t.userData.redraw();
		} // a remembered piece can bring back a picture that was thrown away
	for (const t of now) if (!old.has(t)) t.userData.worn = (t.userData.worn || 0) + 1;
	for (const t of old) if (!now.has(t) && --t.userData.worn < 1 && t.userData.loose) t.dispose();
	hero.worn = now;
}

export function clearAway(root) {
	new MutationObserver(l => {
		const c = [];
		for (const m of l)
			for (const n of m.removedNodes)
				if (n.nodeType === 1) c.push(...(n.tagName === 'CANVAS' ? [n] : n.getElementsByTagName('canvas')));
		if (c.length)
			setTimeout(() => {
				for (const q of c)
					if (!q.isConnected && (q.classList.contains('pic') || q.closest('.card'))) q.width = q.height = 0;
			}, 900);
	}).observe(root, { childList: true, subtree: true });
}
// Collects the canvases a library makes for itself while something runs, and lets them go afterwards
export async function tidy(re, fn) {
	const mk = document.createElement;
	const mine = [];
	document.createElement = function (t, ...a) {
		const e = mk.call(document, t, ...a);
		if (/^canvas$/i.test(t) && re.test(new Error().stack || '')) mine.push(e);
		return e;
	};
	try {
		return await fn();
	} finally {
		document.createElement = mk;
		for (const c of mine) c.width = c.height = 0;
	}
}
if (typeof addEventListener === 'function')
	addEventListener(
		'webglcontextrestored',
		() => {
			for (const t of [...lit]) t.userData.redraw();
		},
		true,
	);
