// Help for somebody who opens a tool for the first time, shared by all tools with handles on the figure
const KEY = 'oc-hints-1';
const read = () => {
	try {
		return JSON.parse(localStorage.getItem(KEY)) || {};
	} catch {
		return {};
	}
};
const known = read();
const keep = k => {
	known[k] = 1;
	try {
		localStorage.setItem(KEY, JSON.stringify(known));
	} catch {}
};
export function makeHints(stage) {
	const css = document.createElement('style');
	const box = document.createElement('div');
	const tag = document.createElement('span');
	const me = document.createElement('span');
	box.className = 'ohints';
	box.setAttribute('aria-hidden', 'true');
	tag.className = 'oname';
	me.className = 'odrag';
	tag.hidden = me.hidden = true;
	box.append(tag, me);
	css.textContent = `.ohints{position:absolute;inset:0;pointer-events:none;z-index:5;overflow:hidden}.ohints span{position:absolute;left:0;top:0;width:max-content;padding:7px 11px;border-radius:6px;background:#101116;color:#fff;font-weight:700;font-size:14px;line-height:1.2}.ohints span[hidden]{display:none}.odrag::after{content:'';position:absolute;width:10px;height:10px;background:#101116;rotate:45deg}.odrag[data-at=right]::after{left:-4px;top:calc(50% - 5px + var(--s,0px))}.odrag[data-at=left]::after{right:-4px;top:calc(50% - 5px + var(--s,0px))}.odrag[data-at=below]::after{top:-4px;left:calc(50% - 5px + var(--s,0px))}.odrag[data-at=above]::after{bottom:-4px;left:calc(50% - 5px + var(--s,0px))}@media (prefers-reduced-motion:no-preference){.odrag{animation:odrag 1.1s ease-in-out infinite alternate}}@keyframes odrag{from{margin-top:-3px}to{margin-top:3px}}`;
	document.head.append(css);
	stage.append(box);
	let now = null;
	let held = null;
	let walls = [];
	let looked = 0;
	const lookRound = (b, r) => {
		const t = performance.now();
		if (t - looked < 250) return;
		looked = t;
		walls = [...document.querySelectorAll('button')]
			.filter(
				c =>
					c !== b &&
					c.parentNode !== b.parentNode &&
					c.offsetWidth &&
					getComputedStyle(c).visibility !== 'hidden',
			)
			.map(c => {
				const o = c.getBoundingClientRect();
				return [o.left - r.left - 4, o.top - r.top - 4, o.right - r.left + 4, o.bottom - r.top + 4];
			});
	};
	const put = (e, x, y) => {
		e.style.translate = `${x.toFixed(0)}px ${y.toFixed(0)}px`;
	};
	const clip = (v, a, b) => Math.min(b, Math.max(a, v));

	function beside(e, f) {
		const r = stage.getBoundingClientRect();
		const x = e.clientX - r.left;
		const y = clip(e.clientY - r.top - tag.offsetHeight / 2, 6, r.height - tag.offsetHeight - 6);
		const w = tag.offsetWidth;
		const h = tag.offsetHeight;
		const a = [x + 40, x - 40 - w];
		const cost = v => {
			const out = Math.max(0, 6 - v) + Math.max(0, v + w + 6 - r.width);
			const on = f
				? Math.max(0, Math.min(v + w, f[2] - r.left) - Math.max(v, f[0] - r.left)) *
					(Math.min(y + h, f[3] - r.top) > Math.max(y, f[1] - r.top) ? 1 : 0)
				: 0;
			return (
				out * 50 + on + walls.filter(o => o[0] < v + w && o[2] > v && o[1] < y + h && o[3] > y).length * 400
			);
		};
		const c = a.map(cost);
		const k = c[0] === c[1] ? (x < r.width / 2 ? 0 : 1) : c[0] < c[1] ? 0 : 1;
		put(tag, a[k], y);
	}
	function name(b, text, free) {
		b.addEventListener('pointerdown', e => {
			held = e.pointerId;
			tag.textContent = typeof text === 'function' ? text() : text;
			tag.hidden = false;
			looked = 0;
			lookRound(b, stage.getBoundingClientRect());
			beside(e, free?.());
		});
		b.addEventListener('pointermove', e => {
			if (held === e.pointerId) beside(e, free?.());
		});
		for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
			b.addEventListener(t, e => {
				if (held === e.pointerId) {
					held = null;
					tag.hidden = true;
				}
			});
	}

	function place() {
		if (!now) return;
		const b = now.get();
		const r = stage.getBoundingClientRect();
		const q =
			b && b.isConnected && b.style.display !== 'none' && !b.hidden ? b.getBoundingClientRect() : null;
		me.hidden = !q || !q.width || held !== null;
		if (!me.hidden) {
			lookRound(b, r);
			const x = q.left + q.width / 2 - r.left;
			const y = q.top + q.height / 2 - r.top;
			const w = me.offsetWidth;
			const h = me.offsetHeight;
			const f = now.free?.();
			const near = [...b.parentNode.children]
				.filter(c => c !== b && c.offsetWidth && c.offsetWidth < 90 && c.style.display !== 'none')
				.map(c => {
					const o = c.getBoundingClientRect();
					return [o.left + o.width / 2 - r.left, o.top + o.height / 2 - r.top];
				});
			const G = Math.max(26, q.width / 2 + 2);
			const k = w / 2 - 12;
			const P = {
				right: [x + G, y - h / 2, 0],
				left: [x - G - w, y - h / 2, 0],
				below: [x - w / 2, y + G, 0],
				above: [x - w / 2, y - G - h, 0],
				'below l': [x - w / 2 - k, y + G, k],
				'below r': [x - w / 2 + k, y + G, -k],
				'above l': [x - w / 2 - k, y - G - h, k],
				'above r': [x - w / 2 + k, y - G - h, -k],
				'right u': [x + G, y - h + 10, h / 2 - 10],
				'right d': [x + G, y - 10, 10 - h / 2],
				'left u': [x - G - w, y - h + 10, h / 2 - 10],
				'left d': [x - G - w, y - 10, 10 - h / 2],
			};
			const bad = ([a, c]) => {
				const out =
					Math.max(0, 6 - a) +
					Math.max(0, a + w + 6 - r.width) +
					Math.max(0, 6 - c) +
					Math.max(0, c + h + 6 - r.height) +
					near.filter(q => q[0] > a - 24 && q[0] < a + w + 24 && q[1] > c - 24 && q[1] < c + h + 24).length *
						4 +
					near.filter(q => q[0] > a - 19 && q[0] < a + w + 19 && q[1] > c - 19 && q[1] < c + h + 19).length *
						10 +
					walls.filter(o => o[0] < a + w && o[2] > a && o[1] < c + h && o[3] > c).length * 12;
				if (!f) return out * 9;
				const ox = Math.min(a + w, f[2] - r.left) - Math.max(a, f[0] - r.left);
				const oy = Math.min(c + h, f[3] - r.top) - Math.max(c, f[1] - r.top);
				return out * 9 + (ox > 0 && oy > 0 ? (ox * oy) / 10 + 90 : 0);
			};
			const best = Object.keys(P).reduce(
				(m, k) => (bad(P[k]) < bad(P[m]) - (k === now.at ? 3 : 0) ? k : m),
				now.at || 'right',
			);
			now.at = best;
			me.dataset.at = best.split(' ')[0];
			me.style.setProperty('--s', P[best][2].toFixed(0) + 'px');
			put(me, P[best][0], P[best][1]);
		}
		requestAnimationFrame(place);
	}
	return {
		name,
		drag(key, get, free, text = 'Drag me') {
			if (known[key]) return false;
			const run = !!now;
			now = { key, get, free };
			me.textContent = text;
			if (!run) place();
			return true;
		},
		done(key) {
			if (key && !known[key]) keep(key);
			if (now?.key === key) {
				now = null;
				me.hidden = true;
			}
		},
		stop() {
			now = null;
			me.hidden = true;
		},
		once(key) {
			if (known[key]) return false;
			keep(key);
			return true;
		},
		knows: key => !!known[key],
		get on() {
			return !!now;
		},
		get key() {
			return now?.key;
		},
	};
}

const SIZE = new WeakMap();
function measure(hero, head, THREE) {
	let q = SIZE.get(hero);
	if (q) return q;
	const v = new THREE.Vector3();
	const inv = head.matrixWorld.clone().invert();
	const lo = [9, 9, 9];
	const hi = [-9, -9, -9];
	hero.group.traverse(m => {
		if (!m.isMesh || !/EyeWhite|EyeIris|FaceMouth/.test(m.name)) return;
		const X = m.geometry.attributes.position;
		const step = Math.max(1, Math.floor(X.count / 200));
		for (let i = 0; i < X.count; i += step) {
			v.fromBufferAttribute(X, i);
			if (m.isSkinnedMesh) m.applyBoneTransform(i, v);
			v.applyMatrix4(m.matrixWorld)
				.applyMatrix4(inv)
				.toArray()
				.forEach((a, e) => {
					if (a < lo[e]) lo[e] = a;
					if (a > hi[e]) hi[e] = a;
				});
		}
	});
	q =
		hi[0] > lo[0]
			? [lo, hi]
			: [
					[-0.07, -0.01, 0.06],
					[0.07, 0.08, 0.09],
				];
	SIZE.set(hero, q);
	return q;
}
export function faceBox(hero, cam, stage, THREE) {
	const b = hero?.av?.bones?.J_Bip_C_Head;
	if (!b) return null;
	const [lo, hi] = measure(hero, b, THREE);
	const r = stage.getBoundingClientRect();
	const v = new THREE.Vector3();
	const X = [];
	const Y = [];
	for (const x of [lo[0], hi[0]])
		for (const y of [lo[1], hi[1]]) {
			v.set(x * 1.08, y, hi[2])
				.applyMatrix4(b.matrixWorld)
				.project(cam);
			X.push(r.left + ((v.x + 1) / 2) * r.width);
			Y.push(r.top + ((1 - v.y) / 2) * r.height);
		}
	return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)];
}
