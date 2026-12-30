// Stickers and graffiti: pictures that lie on a surface like paint
import * as THREE from 'three';
import { material } from './shade.js';
import { keepOut } from './hull.js';
import { sideCanvas, FONTS } from './ink.js';
import { take, lend } from './canvas.js';

const TAU = Math.PI * 2;
const NONE = { n: 0, idx: [], pos: [], nor: [], dye: [], reg: [] };

const line = (g, P, w, c, close) => {
	g.beginPath();
	P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
	if (close) g.closePath();
	g.lineWidth = w;
	g.strokeStyle = c;
	g.lineJoin = g.lineCap = 'round';
	g.stroke();
};
const fill = (g, P, c, edge, w = 0.1) => {
	if (edge) line(g, P, w, edge, true);
	g.beginPath();
	P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
	g.closePath();
	g.fillStyle = c;
	g.fill();
};
const star = (n, R, r, a = -Math.PI / 2) =>
	Array.from({ length: n * 2 }, (_, i) => {
		const t = a + (i / (n * 2)) * TAU;
		const q = i % 2 ? r : Array.isArray(R) ? R[(i / 2) % R.length] : R;
		return [Math.cos(t) * q, Math.sin(t) * q];
	});
const disc = (g, x, y, r, c, ry = r) => {
	g.beginPath();
	g.ellipse(x, y, r, ry, 0, 0, TAU);
	g.fillStyle = c;
	g.fill();
};
const write = (g, t, font, size, c, edge, w, tilt = 0) => {
	g.save();
	g.rotate(tilt);
	g.scale(0.01, 0.01);
	const [, weight, face] = FONTS[font];
	g.font = `${weight} ${size * 100}px ${face}`;
	const wide = g.measureText(t).width;
	const k = Math.min(1, 178 / Math.max(1, wide));
	g.scale(k, Math.min(1.25, k * 1.25));
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.lineJoin = 'round';
	if (edge) {
		g.lineWidth = (w * 100) / k;
		g.strokeStyle = edge;
		g.strokeText(t, 0, 4);
	}
	g.fillStyle = c;
	g.fillText(t, 0, 4);
	g.restore();
};
const S = (n, cols, c, decal, more = {}) => ({
	n,
	tag: 'Stickers',
	cols,
	c,
	r: 0.05,
	decal,
	shape: () => NONE,
	...more,
});

export const STICKERS = {
	sticker: S(
		'Own sticker',
		['Main', 'Edge', 'Pen'],
		['#ffd83a', '#ffffff', '#23252f'],
		(g, c) => {
			fill(g, star(5, 0.8, 0.4), c[0], c[1], 0.22);
			line(
				g,
				[
					[-0.16, -0.06],
					[-0.16, 0.04],
				],
				0.08,
				c[2],
			);
			line(
				g,
				[
					[0.16, -0.06],
					[0.16, 0.04],
				],
				0.08,
				c[2],
			);
			line(
				g,
				[
					[-0.14, 0.18],
					[0, 0.25],
					[0.14, 0.18],
				],
				0.06,
				c[2],
			);
		},
		{ ink: 1 },
	),
	graffiti: S(
		'Graffiti',
		['Paint', 'Edge', 'Shadow'],
		['#ffffff', '#23252f', '#ff5a3c'],
		(g, c, t) => {
			g.save();
			g.translate(0.05, 0.07);
			write(g, t || 'ZAP!', 'marker', 0.92, c[2], c[2], 0.12, -0.16);
			g.restore();
			write(g, t || 'ZAP!', 'marker', 0.92, c[0], c[1], 0.1, -0.16);
			line(
				g,
				[
					[-0.72, 0.56],
					[-0.1, 0.44],
					[0.62, 0.34],
				],
				0.07,
				c[0],
			);
			line(
				g,
				[
					[-0.46, 0.68],
					[0.3, 0.52],
				],
				0.05,
				c[0],
			);
			for (const [x, l] of [
				[-0.5, 0.16],
				[0.22, 0.22],
			])
				line(
					g,
					[
						[x, 0.48],
						[x, 0.5 + l],
					],
					0.045,
					c[0],
				);
		},
		{ words: 1, font: 'marker' },
	),
	tag: S(
		'Bold word',
		['Letters', 'Edge', 'Bar'],
		['#ffffff', '#1c1e28', '#e0344a'],
		(g, c, t) => {
			fill(
				g,
				[
					[-0.94, -0.34],
					[0.96, -0.5],
					[0.9, 0.34],
					[-0.9, 0.46],
				],
				c[2],
				c[1],
				0.06,
			);
			write(g, t || 'NOPE', 'block', 0.62, c[0], c[1], 0.07, -0.07);
		},
		{ words: 1, font: 'block' },
	),
	burst: S('Comic burst', ['Main', 'Edge', 'Mark'], ['#ffd21f', '#23252f', '#e0344a'], (g, c) => {
		fill(g, star(9, [0.92, 0.74, 0.86], 0.5, -0.3), c[0], c[1], 0.1);
		fill(
			g,
			[
				[-0.12, -0.46],
				[0.14, -0.5],
				[0.07, 0.1],
				[-0.06, 0.1],
			],
			c[2],
			c[1],
			0.05,
		);
		disc(g, 0.01, 0.32, 0.105, c[1]);
		disc(g, 0.01, 0.32, 0.082, c[2]);
	}),
	grump: S('Grumpy face', ['Main', 'Edge'], ['#c8ff3a', '#23252f'], (g, c) => {
		disc(g, 0, 0, 0.86, c[1]);
		disc(g, 0, 0, 0.77, c[0]);
		for (const s of [1, -1]) {
			line(
				g,
				[
					[s * 0.46, -0.3],
					[s * 0.18, -0.06],
				],
				0.11,
				c[1],
			);
			line(
				g,
				[
					[s * 0.46, -0.06],
					[s * 0.18, -0.3],
				],
				0.11,
				c[1],
			);
		}
		line(
			g,
			[
				[-0.36, 0.4],
				[-0.18, 0.28],
				[0, 0.38],
				[0.18, 0.28],
				[0.36, 0.4],
			],
			0.1,
			c[1],
		);
	}),
	fishbone: S('Fish bone', ['Bone', 'Back'], ['#ffffff', '#e0344a'], (g, c) => {
		fill(
			g,
			[
				[-0.94, -0.4],
				[0.94, -0.4],
				[0.94, 0.4],
				[-0.94, 0.4],
			],
			c[1],
		);
		fill(
			g,
			[
				[-0.8, 0],
				[-0.6, -0.24],
				[-0.34, -0.22],
				[-0.3, 0.0],
				[-0.34, 0.22],
				[-0.6, 0.24],
			],
			c[0],
		);
		disc(g, -0.56, -0.06, 0.05, c[1]);
		line(
			g,
			[
				[-0.34, 0],
				[0.56, 0],
			],
			0.07,
			c[0],
		);
		for (const [x, h] of [
			[-0.12, 0.24],
			[0.08, 0.21],
			[0.27, 0.17],
			[0.43, 0.12],
		])
			line(
				g,
				[
					[x - 0.04, -h],
					[x + 0.04, 0],
					[x - 0.04, h],
				],
				0.06,
				c[0],
			);
		fill(
			g,
			[
				[0.52, 0],
				[0.8, -0.24],
				[0.72, 0],
				[0.8, 0.24],
			],
			c[0],
		);
	}),
	spark: S('Lightning', ['Main', 'Edge'], ['#ffe14a', '#23252f'], (g, c) =>
		fill(
			g,
			[
				[0.18, -0.92],
				[-0.46, 0.1],
				[-0.06, 0.1],
				[-0.24, 0.92],
				[0.48, -0.22],
				[0.06, -0.22],
			],
			c[0],
			c[1],
			0.14,
		),
	),
	tape: S('Warning tape', ['Main', 'Stripes'], ['#ffd21f', '#23252f'], (g, c) => {
		g.save();
		g.beginPath();
		g.moveTo(-0.97, -0.2);
		for (let i = 0; i <= 6; i++) g.lineTo(-0.97 + (i % 2 ? 0.05 : 0), -0.2 + (i * 0.4) / 6);
		g.lineTo(0.97, 0.2);
		for (let i = 6; i >= 0; i--) g.lineTo(0.97 - (i % 2 ? 0.05 : 0), -0.2 + (i * 0.4) / 6);
		g.closePath();
		g.clip();
		g.fillStyle = c[0];
		g.fillRect(-1, -1, 2, 2);
		for (let x = -1.3; x < 1.3; x += 0.36)
			fill(
				g,
				[
					[x, 0.3],
					[x + 0.18, 0.3],
					[x + 0.58, -0.3],
					[x + 0.4, -0.3],
				],
				c[1],
			);
		g.restore();
	}),
	arrow: S('Arrow', ['Main', 'Edge'], ['#ff5a3c', '#ffffff'], (g, c) =>
		fill(
			g,
			[
				[-0.84, -0.18],
				[0.18, -0.18],
				[0.18, -0.52],
				[0.86, 0.02],
				[0.18, 0.56],
				[0.18, 0.22],
				[-0.84, 0.22],
				[-0.6, 0.02],
			],
			c[0],
			c[1],
			0.14,
		),
	),
	target: S('Rings', ['Main', 'Second'], ['#e0344a', '#ffffff'], (g, c) => {
		for (let i = 0; i < 5; i++) disc(g, 0, 0, 0.92 - i * 0.19, c[i % 2 ? 1 : 0]);
	}),
	eye: S('Eye', ['Iris', 'White', 'Edge'], ['#7a5cff', '#ffffff', '#23252f'], (g, c) => {
		const P = Array.from({ length: 41 }, (_, i) => {
			const t = i / 20 - 1;
			const u = i <= 20 ? t * 1 : 0;
			return i <= 20
				? [-0.92 + (i / 20) * 1.84, -0.58 * Math.sin((i / 20) * Math.PI)]
				: [0.92 - ((i - 20) / 20) * 1.84, 0.46 * Math.sin(((i - 20) / 20) * Math.PI)];
		});
		fill(g, P, c[1], c[2], 0.12);
		disc(g, 0, -0.05, 0.34, c[2]);
		disc(g, 0, -0.05, 0.28, c[0]);
		disc(g, 0, -0.05, 0.13, c[2]);
		disc(g, 0.1, -0.17, 0.07, c[1]);
	}),
	code: S('Bar code', ['Main', 'Back'], ['#23252f', '#ffffff'], (g, c) => {
		fill(
			g,
			[
				[-0.92, -0.56],
				[0.92, -0.56],
				[0.92, 0.56],
				[-0.92, 0.56],
			],
			c[1],
		);
		let x = -0.8;
		[3, 1, 2, 1, 1, 3, 2, 1, 4, 1, 1, 2, 3, 1, 2, 2, 1, 1, 3, 1, 2, 1, 1, 2].forEach((w, i) => {
			if (i % 2 === 0) {
				g.fillStyle = c[0];
				g.fillRect(x, -0.44, w * 0.038, 0.74);
			}
			x += w * 0.038;
		});
		g.fillStyle = c[0];
		for (let i = 0; i < 8; i++) g.fillRect(-0.76 + i * 0.19, 0.37, 0.11, 0.08);
	}),
};

// One sticker as a canvas. q: { c, d, t }
export function picture(I, q, s, cv = take(s)) {
	const g = cv.getContext('2d');
	if (q.d?.length) {
		const one = take(512);
		sideCanvas(q.d, 0, 512, one);
		g.drawImage(one, 0, 0, s, s);
		return cv;
	}
	g.save();
	g.translate(s / 2, s / 2);
	g.scale(s / 2, s / 2);
	I.decal(g, q.c || I.c, q.t);
	g.restore();
	return cv;
}

// on the figure
const white = (() => {
	const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
	t.needsUpdate = true;
	return t;
})();
const DECAL = `{ vec4 pt = texture2D(tDecal, R.xy); if (R.x < .004 || R.x > .996 || R.y < .004 || R.y > .996 || pt.a < .5) discard; c = pt.rgb; gl = .16; me = 0.; em = 0.; }`;
const ABOVE = 0.0007; // metres over the surface

// The triangles under the sticker that hang together with the one it was put on and face the same way
function cut({ s, at, q, I }) {
	const G = s.mesh.geometry;
	const A = G.attributes;
	const P = A.position.array;
	const N = A.normal.array;
	const X = G.index.array;
	const R = I.r * q.s;
	const sg = s.flip ? -1 : 1;
	const { o, x, y, n } = at;
	const near = new Map();
	const T = [];
	const loc = i => {
		const k = i * 3;
		const a = P[k] - o[0];
		const b = P[k + 1] - o[1];
		const c = P[k + 2] - o[2];
		return [
			(a * x[0] + b * x[1] + c * x[2]) / R,
			(a * y[0] + b * y[1] + c * y[2]) / R,
			a * n[0] + b * n[1] + c * n[2],
		];
	};
	const name = i =>
		Math.round(P[i * 3] * 5e3) + '_' + Math.round(P[i * 3 + 1] * 5e3) + '_' + Math.round(P[i * 3 + 2] * 5e3);
	const start = new Set(s.t.map(name));
	let seed = -1;
	for (let i = 0; i < X.length; i += 3) {
		const V = [X[i], X[i + 1], X[i + 2]];
		const k = V[0] * 3;
		if (
			Math.abs(P[k] - o[0]) > R * 2 + 0.06 ||
			Math.abs(P[k + 1] - o[1]) > R * 2 + 0.06 ||
			Math.abs(P[k + 2] - o[2]) > R * 2 + 0.06
		)
			continue;
		let f = 0;
		for (const v of V) f += (N[v * 3] * n[0] + N[v * 3 + 1] * n[1] + N[v * 3 + 2] * n[2]) * sg;
		if (f / 3 < 0.1) continue;
		const L = V.map(loc);
		if (
			L.every(p => p[0] > 1) ||
			L.every(p => p[0] < -1) ||
			L.every(p => p[1] > 1) ||
			L.every(p => p[1] < -1) ||
			L.every(p => Math.abs(p[2]) > R * 1.2 + 0.02)
		)
			continue;
		const id = T.length;
		T.push(V);
		const names = V.map(name);
		if (seed < 0 && names.every(m => start.has(m))) seed = id;
		for (const m of names) (near.get(m) || near.set(m, []).get(m)).push(id);
	}
	if (seed < 0) return null;
	const seen = new Set([seed]);
	const todo = [seed];
	while (todo.length)
		for (const v of T[todo.pop()])
			for (const j of near.get(name(v)))
				if (!seen.has(j)) {
					seen.add(j);
					todo.push(j);
				}
	const map = new Map();
	const idx = [];
	for (const t of seen)
		for (const v of T[t]) {
			if (!map.has(v)) map.set(v, map.size);
			idx.push(map.get(v));
		}
	const m = map.size;
	const g = new THREE.BufferGeometry();
	const F = (k, c, C = Float32Array) =>
		g.setAttribute(k, new THREE.BufferAttribute(new C(m * c), c)).attributes[k].array;
	const p = F('position', 3);
	const nn = F('normal', 3);
	const r = F('aRest', 3);
	const u = F('uv', 2);
	const si = F('skinIndex', 4, A.skinIndex.array.constructor);
	const sw = F('skinWeight', 4, A.skinWeight.array.constructor);
	g.attributes.skinWeight.normalized = A.skinWeight.normalized;
	const up = ABOVE + Math.max(0, q.l || 0) / 1e4;
	for (const [v, w] of map) {
		for (let k = 0; k < 3; k++) {
			nn[w * 3 + k] = N[v * 3 + k] * sg;
			p[w * 3 + k] = P[v * 3 + k] + N[v * 3 + k] * sg * up;
		}
		const L = loc(v);
		r[w * 3] = L[0] * 0.5 + 0.5;
		r[w * 3 + 1] = L[1] * 0.5 + 0.5;
		u[w * 2] = 0;
		u[w * 2 + 1] = 0.5;
		for (let k = 0; k < 4; k++) {
			si[w * 4 + k] = A.skinIndex.array[v * 4 + k];
			sw[w * 4 + k] = A.skinWeight.array[v * 4 + k];
		}
	}
	g.setIndex(idx);
	const M = G.morphAttributes.position;
	if (M) {
		g.morphAttributes.position = M.map(a => {
			const b = new Float32Array(m * 3);
			for (const [v, w] of map) for (let k = 0; k < 3; k++) b[w * 3 + k] = a.array[v * 3 + k];
			return new THREE.BufferAttribute(b, 3);
		});
		g.morphTargetsRelative = G.morphTargetsRelative;
	}
	return g;
}

// Keeps the sticker meshes of a figure in step with its list of placed units
export class Stickers {
	constructor(hero) {
		this.hero = hero;
		this.on = new Map();
	}
	tex(u) {
		const s = u.I.r * u.q.s < 0.045 ? 256 : 512;
		const t = lend(
			() => picture(u.I, u.q, s),
			q => {
				q.colorSpace = THREE.SRGBColorSpace;
				q.anisotropy = 4;
			},
		);
		if (u.I.font && !u.q.d?.length && globalThis.document?.fonts) {
			const [, w, f] = FONTS[u.I.font];
			const font = w + ' 40px ' + f;
			if (!document.fonts.check?.(font))
				document.fonts.load(font).then(
					() => {
						const e = [...this.on.values()].find(x => x.tex === t);
						if (e) {
							e.look = '';
							this.set(this.last);
						}
					},
					() => {},
				);
		}
		return t;
	}
	drop(e) {
		const h = this.hero;
		h.root.remove(e.mesh);
		const i = h.meshes.indexOf(e.mesh);
		if (i >= 0) h.meshes.splice(i, 1);
		e.mesh.geometry.dispose();
		e.mesh.material.dispose();
		e.tex.dispose();
	}
	set(units) {
		this.last = units;
		const h = this.hero;
		const left = new Set(this.on.keys());
		units.forEach((u, order) => {
			if (!u.I.decal) return;
			const id = u.i + ':' + u.side;
			const key = JSON.stringify([u.q.k, u.q.p, u.q.n, u.q.on, u.q.r, u.q.s, u.q.l]);
			const look = JSON.stringify([u.q.k, u.q.c, u.q.d, u.q.t, u.I.r * u.q.s < 0.045]);
			let e = this.on.get(id);
			left.delete(id);
			if (e && (e.to !== u.s.mesh || e.key !== key || e.at !== u.at)) {
				const g = e.to === u.s.mesh ? cut(u) : null;
				if (g) {
					e.mesh.geometry.dispose();
					e.mesh.geometry = g;
					this.tie(e.mesh, u.s.mesh);
					e.key = key;
					e.at = u.at;
				} else {
					this.drop(e);
					this.on.delete(id);
					e = null;
				}
			}
			if (!e) {
				const g = cut(u);
				if (!g) return;
				const tex = this.tex(u);
				const m = new THREE.SkinnedMesh(
					g,
					material(
						{
							map: white,
							kind: 'cloth',
							alpha: 'OPAQUE',
							dyeing: false,
							gloss: 0.2,
							metal: 0,
							emit: 0,
							design: DECAL,
							decal: tex,
						},
						h.headU,
					),
				);
				m.material.polygonOffset = true;
				m.material.polygonOffsetFactor = -1;
				m.material.polygonOffsetUnits = -2 - order;
				m.frustumCulled = false;
				m.name = 'sticker_CLOTH';
				Object.assign(m.userData, { key: 'placed', fur: 0, sticker: 1 });
				m.castShadow = false;
				m.receiveShadow = u.s.mesh.receiveShadow;
				m.renderOrder = u.s.mesh.renderOrder;
				m.bind(h.av.skel, new THREE.Matrix4());
				this.tie(m, u.s.mesh);
				const ps = h.av.list.filter(p => p.key === u.s.mesh.userData.key && p.kind !== 'hair');
				if (ps.length && u.s.mesh.geometry.attributes.pushP)
					try {
						keepOut(h, m, ps);
					} catch (err) {
						console.warn('sticker without push', err.message);
					}
				h.root.add(m);
				h.meshes.push(m);
				this.on.set(id, { mesh: m, tex, to: u.s.mesh, key, look, at: u.at });
			} else if (e.look !== look) {
				e.tex.dispose();
				e.tex = this.tex(u);
				e.mesh.material.userData.u.tDecal.value = e.tex;
				e.look = look;
			}
		});
		for (const id of left) {
			this.drop(this.on.get(id));
			this.on.delete(id);
		}
	}
	// face shapes are shared with the surface below, so a sticker on a cheek smiles along
	tie(m, to) {
		if (m.geometry.morphAttributes.position) {
			m.updateMorphTargets();
			m.morphTargetInfluences = to.morphTargetInfluences;
			m.morphTargetDictionary = to.morphTargetDictionary;
		}
	}
}
