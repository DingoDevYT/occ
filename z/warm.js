import * as THREE from 'three';
import { material, headU } from './shade.js';
import { pushes } from './hull.js';
const tick = () => new Promise(r => setTimeout(r, 4));
const now = () => performance.now();
const pinned = new WeakSet();
const depth = new Map();
let small = null;
// A finished shader stays for good
export const pin = R => {
	for (const p of R.info.programs)
		if (!pinned.has(p)) {
			pinned.add(p);
			p.usedTimes++;
		}
};

function shadowOf(m) {
	const M = m.material;
	const k = [
		M.alphaTest > 0,
		!!M.map,
		m.isSkinnedMesh,
		m.geometry.morphAttributes.position?.length || 0,
	].join();
	let d = depth.get(k);
	if (!d) {
		depth.set(
			k,
			(d = new THREE.MeshDepthMaterial({
				depthPacking: THREE.RGBADepthPacking,
				side: THREE.DoubleSide,
				alphaTest: M.alphaTest,
			})),
		);
		d.map = M.map;
	}
	return d;
}
// Starts every shader that root needs. Returns at once; the work goes on in the background
export function start(R, stage, scene, cam, root) {
	const was = R.getRenderTarget();
	const to = stage.col || (small ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
	const keep = [];
	R.setRenderTarget(to);
	R.compile(root, cam, scene);
	root.traverse(m => {
		if (m.isMesh && m.castShadow) {
			keep.push([m, m.material]);
		}
	});
	for (const q of keep) q[0].material = shadowOf(q[0]);
	try {
		R.compile(root, cam, scene);
	} finally {
		for (const [m, M] of keep) m.material = M;
	}
	R.setRenderTarget(was);
	pin(R);
}
// Starts on shaders before the meshes that need them exist
let page = null;
const begun = new Set();
const tiny = new Map();
export const onPage = p => {
	page = p;
}; // { R, stage, scene, cam }
const small3 = n => {
	let g = tiny.get(n);
	if (!g) {
		g = new THREE.BufferGeometry();
		const a = s => new THREE.BufferAttribute(new Float32Array(3 * s), s);
		for (const [k, s] of [
			['position', 3],
			['normal', 3],
			['aRest', 3],
			['uv', 2],
			['skinIndex', 4],
			['skinWeight', 4],
		])
			g.setAttribute(k, a(s));
		if (n) {
			g.morphAttributes.position = Array(n).fill(a(3));
			g.morphTargetsRelative = true;
		}
		tiny.set(n, g);
	}
	return g;
};
export function early(list) {
	if (!page || !list?.length) return;
	const root = new THREE.Group();
	const head = headU();
	const none = { value: new Float32Array(48) };
	for (const { o, face = 0, push } of list) {
		const m = material(o, head);
		if (push) pushes(m, { pushR: none }, push === 2);
		const k = [m.customProgramCacheKey(), m.transparent, m.alphaTest > 0, m.side, face].join();
		if (begun.has(k)) {
			m.dispose();
			continue;
		}
		begun.add(k);
		const q = new THREE.SkinnedMesh(small3(face), m);
		q.castShadow = o.kind !== 'flat' && o.shadow !== 0;
		q.receiveShadow = true;
		root.add(q);
	}
	if (!root.children.length) return;
	start(page.R, page.stage, page.scene, page.cam, root);
	done(page.R).then(() => root.traverse(q => q.material?.dispose()));
}
// The page's own finishing passes
export function startStage(R, stage) {
	const was = R.getRenderTarget();
	R.setRenderTarget((small ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })));
	for (const m of [stage.occm, stage.bright, stage.blur]) {
		stage.q.material = m;
		R.compile(stage.qs, stage.qc);
	}
	R.setRenderTarget(null);
	stage.q.material = stage.mixm;
	R.compile(stage.qs, stage.qc);
	R.setRenderTarget(was);
	pin(R);
}
export async function done(R, ms = 20000) {
	const t = now();
	while (now() - t < ms && !R.info.programs.every(p => p.isReady())) await tick();
	let s = now();
	for (const p of R.info.programs) {
		if (used.has(p)) continue;
		used.add(p);
		p.getUniforms();
		p.getAttributes();
		if (now() - s > 8) {
			await tick();
			s = now();
		}
	}
}
const used = new WeakSet();
// Everything at once: call it after building a character and before putting it in the scene
export async function ready(R, stage, scene, cam, root) {
	start(R, stage, scene, cam, root);
	await done(R);
	const seen = new Set();
	let s = now();
	const T = [];
	root.traverse(m => {
		if (!m.isMesh) return;
		for (const M of [].concat(m.material)) {
			T.push(M.map);
			for (const u of Object.values(M.userData.u || {})) if (u.value?.isTexture) T.push(u.value);
		}
	});
	for (const t of T) {
		if (!t || seen.has(t) || !t.image) continue;
		seen.add(t);
		R.initTexture(t);
		if (now() - s > 8) {
			await tick();
			s = now();
		}
	}
}
