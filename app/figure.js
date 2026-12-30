// Puts a finished character into one .glb: one picture for all colours, one skeleton, one face with all its shapes, clips with few keys
import { Glb, bytes4, png, bleed, thin, limits } from './glb.js';
import { simplify } from './simplify.js';
import { unwrap } from './unwrap.js';
import { rig, BODY } from './rig.js';
import { drape, legsOf } from './drape.js';
const { hypot, max, min } = Math;

export const SHAPES = [
	'ALL_Angry',
	'ALL_Fun',
	'ALL_Joy',
	'ALL_Sorrow',
	'ALL_Surprised',
	'BRW_Angry',
	'BRW_Fun',
	'BRW_Joy',
	'BRW_Sorrow',
	'BRW_Surprised',
	'BRW_Side',
	'EYE_Natural',
	'EYE_Angry',
	'EYE_Close',
	'EYE_Close_L',
	'EYE_Close_R',
	'EYE_Fun',
	'EYE_Joy',
	'EYE_Joy_L',
	'EYE_Joy_R',
	'EYE_Sorrow',
	'EYE_Surprised',
	'EYE_Spread',
	'MTH_Up',
	'MTH_Down',
	'MTH_Angry',
	'MTH_Neutral',
	'MTH_Fun',
	'MTH_Joy',
	'MTH_Sorrow',
	'MTH_Surprised',
	'MTH_A',
	'MTH_I',
	'MTH_U',
	'MTH_E',
	'MTH_O',
	'MTH_Side',
];
const PIECE = {
	body: 'Body',
	top: 'Top',
	outer: 'Jacket',
	legs: 'Bottoms',
	shoes: 'Shoes',
	placed: 'Placed',
	coat: 'Fur',
	headform: 'Head',
	headfur: 'Head',
	limbfur: 'Paws',
	limbs: 'Paws',
	back: 'Bag',
};
const pieceOf = s =>
	s.shapes
		? 'Face'
		: /^(hair|mane|fringe|sidelocks|backhair|hx\d|locks?)$/.test(s.key) || s.kind === 2
			? 'Hair'
			: PIECE[s.key] || s.key[0].toUpperCase() + s.key.slice(1).replace(/[^A-Za-z0-9]/g, '');
export const GONE = 2;
export const PAINTED = 4;

export async function figure(o) {
	const k = o.scale || 1;
	const S = [];
	const rest = o.breathe || (() => {});
	const /* lets the page draw in between */ net = new Set(
			(o.av.sheets || []).flatMap(q => q.ids).map(id => o.av.bones.indexOf(id)),
		);
	const bends = s => {
		if (!net.size) return null;
		const n = s.P.length / 3;
		const l = new Uint8Array(n);
		for (let v = 0; v < n; v++) {
			let w = 0;
			for (let e = v * 4; e < v * 4 + 4; e++) if (s.sw[e] && net.has(s.si[e])) w += s.sw[e];
			l[v] = w > 0.3 ? 1 : 0;
		}
		return l;
	};
	for (const s of o.surfaces) {
		await rest();
		const { P, I } = s;
		const idx = [];
		for (let i = 0; i < I.length; i += 3) {
			const a = I[i] * 3;
			const b = I[i + 1] * 3;
			const c = I[i + 2] * 3;
			const ux = P[b] - P[a];
			const uy = P[b + 1] - P[a + 1];
			const uz = P[b + 2] - P[a + 2];
			const vx = P[c] - P[a];
			const vy = P[c + 1] - P[a + 1];
			const vz = P[c + 2] - P[a + 2];
			if (hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-12)
				idx.push(I[i], I[i + 1], I[i + 2]);
		}
		if (idx.length)
			S.push({ ...s, I: s.key === 'placed' ? idx : simplify({ ...s, I: idx, calm: bends(s) }) });
	}
	/* colours */ const U = unwrap(S, o.size || 2048);
	const size = U.size;
	const px = await o.paint(U, S);
	const mats = S.map((s, i) => {
		let part = 0;
		let gone = 0;
		let all = 0;
		let clear = 0;
		for (const [x, y, w, h] of U.list[i].rects)
			for (let r = y; r < y + h; r++)
				for (let c = x; c < x + w; c++) {
					const a = px[(r * size + c) * 4 + 3];
					if (!a) continue;
					all++;
					if (a < 16) clear++;
					if (a < 128) gone++;
					if (a > 24 && a < 232) part++;
				}
		return clear === all
			? -1 /* nothing to see at all: left out */
			: s.soft && part > all * 0.01
				? 2
				: gone > all * 0.002
					? 1
					: 0;
	});
	const lost = S.filter((s, i) => mats[i] < 0 && s.kind < 4);
	if (lost.length) throw new Error('could not paint ' + lost.map(s => s.name).join(', '));
	S.forEach((s, i) => {
		const hard = mats[i] < 2;
		for (const [x, y, w, h] of U.list[i].rects)
			for (let r = y; r < y + h; r++)
				for (let c = x; c < x + w; c++) {
					const q = (r * size + c) * 4 + 3;
					const a = px[q];
					if (!a) continue;
					px[q] =
						mats[i] === 0
							? 255
							: max(1, hard ? (a < 128 ? 1 : 255) : Math.round(((a - PAINTED) / (255 - PAINTED)) * 255));
				}
	});
	fringe(px, size);
	bleed(px, size, size, 6);
	for (let i = 0; i < px.length; i += 4)
		if (!px[i + 3]) {
			px[i] = px[i + 1] = px[i + 2] = 128;
			px[i + 3] = 255;
		} else {
			if (px[i + 3] === 1) px[i + 3] = 0;
			for (let c = i; c < i + 3; c++) px[c] = min(254, px[c] + (px[c] & 1));
		}
	await rest();
	/* bones */ const used = new Uint8Array(o.av.bones.length);
	for (const s of S)
		for (const v of s.I) for (let e = v * 4; e < v * 4 + 4; e++) if (s.sw[e] > 0.004) used[s.si[e]] = 1;
	const G = rig(o.av, used, k);
	const nb = G.bones.length;
	const g = new Glb();
	const j = g.json;
	j.nodes = G.bones.map((b, i) => {
		const p = b.parent < 0 ? [0, 0, 0] : G.bones[b.parent].at;
		const kids = G.bones.reduce((l, q, c) => {
			if (q.parent === i) l.push(c);
			return l;
		}, []);
		return {
			name: b.name,
			translation: b.at.map((v, c) => +(v - p[c]).toFixed(6)),
			...(kids.length ? { children: kids } : {}),
		};
	});
	{
		const W = [];
		j.nodes.forEach((n, i) => {
			const p = G.bones[i].parent;
			W[i] = n.translation.map((v, c) => v + (p < 0 ? 0 : W[p][c]));
		});
		const m = new Float32Array(nb * 16);
		W.forEach((w, i) => m.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -w[0], -w[1], -w[2], 1], i * 16));
		j.skins.push({
			name: 'Skeleton',
			skeleton: 0,
			joints: G.bones.map((_, i) => i),
			inverseBindMatrices: g.put(m, 'MAT4'),
		});
	}
	/* materials: all three read the same picture */ const pic = g.picture(await png(px, size, size));
	const M = [];
	const mat = t => {
		let i = M.indexOf(t);
		if (i < 0) {
			i = M.push(t) - 1;
			j.materials.push({
				name: ['OC_Solid', 'OC_Cutout', 'OC_Soft'][t],
				pbrMetallicRoughness: { baseColorTexture: { index: pic }, metallicFactor: 0, roughnessFactor: 1 },
				doubleSided: true,
				...(t ? { alphaMode: t === 1 ? 'MASK' : 'BLEND' } : {}),
				...(t === 1 ? { alphaCutoff: 0.5 } : {}),
			});
		}
		return i;
	};
	const pieces = new Map();
	S.forEach((s, i) => {
		if (mats[i] < 0) return;
		const n = pieceOf(s);
		const p = pieces.get(n) || pieces.set(n, new Map()).get(n);
		(p.get(mats[i]) || p.set(mats[i], []).get(mats[i])).push(i);
	});
	let tris = 0;
	let points = 0;
	const rootKids = [0];
	const mid = G.bones[G.ix.J_Bip_C_Hips].at[2];
	for (const [n, parts] of [...pieces].sort((a, b) => ORDER(a[0]) - ORDER(b[0]))) {
		const face = n === 'Face';
		const mesh = { name: n, primitives: [] };
		for (const t of [0, 1, 2]) {
			const l = parts.get(t);
			if (!l) continue;
			await rest();
			const nv = l.reduce((s, i) => s + U.list[i].src.length, 0);
			const ni = l.reduce((s, i) => s + U.list[i].idx.length, 0);
			const P = new Float32Array(nv * 3);
			const N = new Float32Array(nv * 3);
			const T = new Uint16Array(nv * 2);
			const B = nb > 256 ? new Uint16Array(nv * 4) : new Uint8Array(nv * 4);
			const W = new Uint8Array(nv * 4);
			const X = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
			const D = face ? SHAPES.map(() => new Float32Array(nv * 3)) : [];
			let at = 0;
			let xi = 0;
			let zero = -1;
			for (const i of l) {
				const s = S[i];
				const { src, idx, uv } = U.list[i];
				const fixed = (s.shapes || []).filter(q => q.on);
				const memo = new Map();
				src.forEach((v, q) => {
					const a = (at + q) * 3;
					let nx = s.N[v * 3];
					let ny = s.N[v * 3 + 1];
					let nz = s.N[v * 3 + 2];
					const nl = hypot(nx, ny, nz);
					if (nl < 1e-6) {
						nx = 0;
						ny = 1;
						nz = 0;
					} else {
						nx /= nl;
						ny /= nl;
						nz /= nl;
					}
					N[a] = nx;
					N[a + 1] = ny;
					N[a + 2] = nz;
					for (let c = 0; c < 3; c++) {
						let p = s.P[v * 3 + c];
						for (const f of fixed) p += f.d[v * 3 + c] * f.on;
						P[a + c] = p * k;
					}
					T[(at + q) * 2] = Math.round(min(1, max(0, uv[q * 2])) * 65535);
					T[(at + q) * 2 + 1] = Math.round(min(1, max(0, uv[q * 2 + 1])) * 65535);
					let w = memo.get(v);
					if (!w) memo.set(v, (w = G.weigh(s.si, s.sw, v)));
					w.forEach(([b], e) => {
						B[(at + q) * 4 + e] = b;
					});
					if (w.some(([b, q2]) => q2 > 0.3 && G.soft(b))) {
						const x = P[a];
						const z = P[a + 2] - mid;
						const l = hypot(x, z) || 1;
						const into = -(nx * x + nz * z) / l;
						if (into > 0.5)
							for (let c = 0; c < 3; c++) P[a + c] += [nx, ny, nz][c] * 0.001 * k * min(1, (into - 0.5) * 4);
					}
					bytes4(
						w.map(e => e[1]),
						W,
						(at + q) * 4,
					);
					for (let e = 0; e < 4; e++) if (!W[(at + q) * 4 + e]) B[(at + q) * 4 + e] = 0;
				});
				for (const f of s.shapes || []) {
					const e = SHAPES.indexOf(f.name);
					if (e < 0 || !f.d) continue;
					src.forEach((v, q) => {
						for (let c = 0; c < 3; c++) D[e][(at + q) * 3 + c] = f.d[v * 3 + c] * k;
					});
				}
				for (const q of idx) X[xi++] = at + q;
				at += src.length;
			}
			mesh.primitives.push({
				attributes: {
					POSITION: g.put(P, 'VEC3', { ends: 1, target: 34962 }),
					NORMAL: g.put(N, 'VEC3', { target: 34962 }),
					TEXCOORD_0: g.put(T, 'VEC2', { norm: 1, target: 34962 }),
					JOINTS_0: g.put(B, 'VEC4', { target: 34962 }),
					WEIGHTS_0: g.put(W, 'VEC4', { norm: 1, target: 34962 }),
				},
				indices: g.put(X, 'SCALAR', { target: 34963 }),
				material: mat(t),
				...(face
					? {
							targets: D.map(d => {
								const none = !d.some(x => x);
								const i = none && zero >= 0 ? zero : g.put(d, 'VEC3', { ends: 1, target: 34962 });
								if (none) zero = i;
								return { POSITION: i };
							}),
						}
					: {}),
			});
			tris += ni / 3;
			points += nv;
		}
		if (face) {
			mesh.weights = SHAPES.map(() => 0);
			mesh.extras = { targetNames: SHAPES };
		}
		j.meshes.push(mesh);
		rootKids.push(j.nodes.push({ name: n, mesh: j.meshes.length - 1, skin: 0 }) - 1);
	}
	const wide = G.sheets.some(q => !q.cape) && legsOf(G, S);
	for (const c of o.clips || []) {
		await rest();
		const a = {
			name: c.name + (c.loop ? '-loop' : ''),
			channels: [],
			samplers: [],
			extras: { loop: !!c.loop, ...(c.speed ? { metresPerSecond: +(c.speed * k).toFixed(3) } : {}) },
		};
		const body = c.tracks.filter(t => G.ix[t.bone] < BODY.length);
		for (const t of wide ? [...body, ...drape(G, wide, { tracks: body, loop: c.loop })] : body) {
			const move = t.path === 'translation';
			let v = t.v;
			if (move) {
				const z = o.av.J.Root || [0, 0, 0];
				v = Float32Array.from(t.v, (x, i) => (x + z[i % 3]) * k);
			}
			const q = thin(
				t.t,
				v,
				move ? 3 : 4,
				move ? 0.0008 : t.cloth ? 0.025 : /Index|Middle|Ring|Little|Thumb/.test(t.bone) ? 0.02 : 0.004,
			);
			a.channels.push({
				sampler:
					a.samplers.push({ input: g.keys(q.t, 'SCALAR', 1), output: g.keys(q.v, move ? 'VEC3' : 'VEC4') }) -
					1,
				target: { node: G.ix[t.bone], path: t.path },
			});
		}
		if (a.channels.length) (j.animations ||= []).push(a);
	}
	j.scenes.push({ name: o.name || 'Character', nodes: rootKids });
	if (o.extras) j.asset.extras = o.extras;
	return {
		buf: g.done(),
		tris: Math.round(tris),
		points,
		bones: nb,
		clips: (j.animations || []).length,
		clipInfo: (j.animations || []).map(a => ({ name: a.name, ...a.extras })),
		rig: G,
		layout: U,
		px,
		size,
		pieces: [...pieces.keys()],
	};
}
const ORDER = n => {
	const i = ['Body', 'Face', 'Head', 'Paws', 'Hair'].indexOf(n);
	return i < 0 ? 9 : i;
};
// Dots that were cut away take the colour beside them, so the rim of a hole has no dark line
function fringe(px, n) {
	for (let r = 0; r < 3; r++) {
		const set = [];
		for (let i = 0; i < n * n; i++) {
			if (px[i * 4 + 3] !== 1 || px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) continue;
			const x = i % n;
			for (const q of [x ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n])
				if (
					q >= 0 &&
					q < n * n &&
					px[q * 4 + 3] &&
					(px[q * 4 + 3] > 1 || px[q * 4] + px[q * 4 + 1] + px[q * 4 + 2])
				) {
					set.push(i, q);
					break;
				}
		}
		for (let k = 0; k < set.length; k += 2)
			for (let c = 0; c < 3; c++) px[set[k] * 4 + c] = px[set[k + 1] * 4 + c];
	}
}
