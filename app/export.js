// Game files. The look is drawn by shaders, so all colours are first painted onto one ordinary picture; figure.js then writes the .glb
import * as THREE from 'three';
import { bake } from '../z/motion.js';
import { clipsOf, closed, skirted } from '../z/life.js';
import { G } from '../z/shade.js';
import { breathe } from '../z/memo.js';
import { make, tallness } from './config.js';
import { figure } from './figure.js';
import { NAMES, BODY } from './rig.js';
import { crc } from './glb.js';
import { drop } from './app.js';
const BASIC = [
	'idle-a',
	'idle-subtle',
	'idle-foldarms',
	'walk',
	'walk-relaxed',
	'jog',
	'run-anime',
	'sprint',
	'jump-start',
	'jump-air',
	'jump-land',
	'kick-spin',
	'punch-cross',
	'punch-jab',
	'greeting',
	'cheer-two-arms',
	'dance-arm-pump',
	'sit-ground-idle',
	'hit-chest',
	'victory',
];
// How finely each surface is painted, next to plain cloth: faces most, hair least
const fine = (m, own) => {
	const n = m.name;
	const k = m.material.userData.u?.uKind.value;
	const key = m.userData.key;
	return k === 5
		? 7
		: /EyeWhite/.test(n)
			? 3
			: /FaceMouth/.test(n)
				? 2.5
				: k === 4
					? 4.5
					: k === 3
						? 4
						: k === 2
							? 0.7
							: key === 'placed'
								? own
									? 5
									: 2.2
								: /^(headfur|headform|wholehead)$/.test(key)
									? 1.6
									: 1;
};

const readBy = (m, A) =>
	[
		A.uv && {
			a: A.uv.array,
			n: 2,
			...(m.material.userData.u?.uKind.value === 1 ? { same: 1, tol: [0.5, 0.02] } : { tol: [0.006, 0.006] }),
		},
		A.aEdge && { a: A.aEdge.array, n: 3, tol: [0.0006, 0.004, 0.02] },
	].filter(Boolean);
// Draws every surface flat onto its place on the picture with its own shader, colours only, no light
const FLAT = () =>
	new THREE.ShaderMaterial({
		vertexShader:
			'attribute vec2 aAtlas; void main() { gl_Position = vec4(aAtlas.x * 2. - 1., 1. - aAtlas.y * 2., 0., 1.); }',
		fragmentShader: 'void main() { gl_FragColor = vec4(0., 0., 0., 2. / 255.); }',
		side: THREE.DoubleSide,
		depthTest: false,
		depthWrite: false,
	});
// Only the colour half of a surface's shader is used
const VERTEX = (edge, magic) => `#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
attribute vec2 aAtlas; attribute vec3 aRest; varying vec3 vW, vWN, vR; flat varying float vG;${edge ? ' attribute vec3 aEdge; varying vec3 vE;' : ''}${magic ? ' varying vec3 vRV, vUp;' : ''}
void main() {
#include <uv_vertex>
#include <color_vertex>
 vW = position; vWN = normalize(normal); vR = aRest; vG = uv.x;${edge ? ' vE = aEdge;' : ''}${magic ? ' vRV = normalize(normal); vUp = vec3(0., 1., 0.);' : ''} gl_Position = vec4(aAtlas.x * 2. - 1., 1. - aAtlas.y * 2., 0., 1.); }`;
const painter = (R, h) => (U, S) => {
	const n = U.size;
	const T = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: false });
	const scene = new THREE.Scene();
	const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -50, 50);
	const was = {
		t: R.getRenderTarget(),
		c: R.getClearColor(new THREE.Color()),
		a: R.getClearAlpha(),
		auto: R.autoClear,
		pass: G.uPass.value,
		time: G.uTime.value,
	};
	const flat = FLAT();
	const px = new Uint8Array(n * n * 4);
	cam.position.set(0, h.av.E.eye[1], 8);
	cam.updateMatrixWorld(true);
	scene.add(new THREE.DirectionalLight());
	h.headU.uFx.value.set(0, 0, 0, 0);
	h.headU.uLive?.value.forEach(v => v.set(0, 0, 0, 0));
	G.uPass.value = G.uTime.value = 0;
	try {
		R.setRenderTarget(T);
		R.setClearColor(0, 0);
		R.clear();
		R.autoClear = false;
		S.forEach((s, i) => {
			const { src, idx, uv } = U.list[i];
			const g = new THREE.BufferGeometry();
			const A = s.mesh.geometry.attributes;
			const one = s.mesh.material;
			if (s.mesh.userData.key === 'body' && one.userData.u?.uTopE) h.underEdge(one.userData.u);
			for (const k in A) {
				if (/^skin/.test(k)) continue;
				const c = A[k].itemSize;
				const from = k === 'position' ? s.P : k === 'normal' ? s.N : A[k].array;
				const to = new Float32Array(src.length * c);
				src.forEach((v, q) => {
					for (let e = 0; e < c; e++) to[q * c + e] = from[v * c + e];
				});
				g.setAttribute(k, new THREE.BufferAttribute(to, c));
			}
			g.setAttribute('aAtlas', new THREE.BufferAttribute(uv, 2));
			g.setIndex(new THREE.BufferAttribute(idx, 1));
			const keep = one.userData;
			const pre = one.onBeforeCompile;
			one.userData = {};
			const m = one.clone();
			one.userData = m.userData = keep;
			m.side = THREE.DoubleSide;
			m.transparent = false;
			m.depthTest = m.depthWrite = false;
			m.alphaTest = 0;
			m.onBeforeCompile = q => {
				pre.call(m, q);
				q.vertexShader = VERTEX(
					/varying vec3 vE;/.test(q.fragmentShader),
					/varying vec3 vRV/.test(q.fragmentShader),
				);
				q.fragmentShader = q.fragmentShader
					.replace('#include <alphatest_fragment>', 'float seeThrough = diffuseColor.a;')
					.replace(
						/\}\s*$/,
						' gl_FragColor = vec4(pow(clamp(diffuseColor.rgb * (1. + em), 0., 1.), vec3(1. / 2.2)), (4. + 251. * clamp(seeThrough, 0., 1.)) / 255.); }',
					);
			};
			m.customProgramCacheKey = () => 'paint' + one.customProgramCacheKey();
			const q = new THREE.Mesh(g, flat);
			q.frustumCulled = false;
			scene.add(q);
			R.render(scene, cam);
			q.material = m;
			R.render(scene, cam);
			scene.remove(q);
			g.dispose();
			m.dispose();
		});
		R.readRenderTargetPixels(T, 0, 0, n, n, px);
	} finally {
		R.setRenderTarget(was.t);
		R.setClearColor(was.c, was.a);
		R.autoClear = was.auto;
		G.uPass.value = was.pass;
		G.uTime.value = was.time;
		T.dispose();
		flat.dispose();
	}
	const L = n * 4;
	const row = new Uint8Array(L);
	for (let y = 0; y < n / 2; y++) {
		const a = y * L;
		const b = (n - 1 - y) * L;
		row.set(px.subarray(a, a + L));
		px.copyWithin(a, b, b + L);
		px.set(row, b);
	}
	return px;
};
// One character as numbers: what is worn, where every point hangs, and its moves
export async function model(cfg, R) {
	const h = await make(cfg);
	const av = h.av;
	try {
		const names = [...av.B.names, ...(h.sides || [])].map(shapeName);
		const always = Object.keys(h.always || {});
		const surfaces = [];
		for (const m of h.meshes) {
			if (!m.visible || h.peek?.includes(m) || m.userData.sticker) continue;
			/* stickers are not in the 3D file yet */ const placed = m.userData.key === 'placed';
			const lines = m.userData.key === 'strips';
			const solids = m.userData.key === 'shapes';
			const g = placed ? h.placed.fixed() : lines ? h.strips.fixed() : solids ? h.shapes.fixed() : m.geometry;
			const A = g.attributes;
			const mt = g.morphAttributes.position;
			if (!g.index.count) continue;
			surfaces.push({
				mesh: m,
				key: m.userData.key || 'part',
				name: m.name,
				kind: m.material.userData.u?.uKind.value,
				soft: m.material.transparent && m.material.userData.u?.uKind.value !== 2,
				d: fine(m, placed && !!h.placed.pic),
				P: A.position.array,
				N: A.normal.array,
				I: g.index.array,
				si: A.skinIndex.array,
				sw: A.skinWeight.array,
				also: placed || lines || solids ? [] : readBy(m, A),
				...(mt
					? {
							shapes: names.map((n, i) => ({
								name: n,
								d: mt[i]?.array,
								on: always.includes(n.toLowerCase()) ? 1 : 0,
							})),
						}
					: {}),
			});
		}
		const clips = [];
		const lap = skirted(h);
		for (const n of [...new Set([...clipsOf(cfg.persona), ...BASIC])]) {
			const c = await bake(av, lap ? closed(n, cfg.persona, cfg, av) : n).catch(
				e => (console.warn('clip ' + n, e), null),
			);
			if (c && !c.userData?.source)
				clips.push({
					name: n,
					loop: c.userData?.loop,
					speed: c.userData?.gait ? c.userData.speed : 0,
					tracks: c.tracks.map(t => {
						const i = t.name.lastIndexOf('.');
						return {
							bone: t.name.slice(0, i),
							path: t.name.slice(i + 1) === 'position' ? 'translation' : 'rotation',
							t: t.times,
							v: t.values,
						};
					}),
				});
		}
		return await figure({
			name: cfg.name,
			scale: tallness(cfg),
			av: {
				J: av.J,
				par: av.par,
				bones: av.skel.bones.map(b => b.name),
				springs: av.springs,
				sheets: av.sheets,
			},
			surfaces,
			clips,
			breathe,
			paint: painter(R, h),
			extras: { made: 'OCC', rig: 'oc-1', sources: SOURCES, type: cfg.kind === 'petit' ? 'Petit' : 'Action' },
		});
	} finally {
		drop(h);
	}
}
const SOURCES =
	'Bodies and sample hair: pixiv VRoid sample models, CC0. Animations: Quaternius and Mesh2Motion, CC0.';
const shapeName = n => {
	const q = n.replace(/^.*Fcl_/, '');
	return q === 'side_smile' ? 'MTH_Side' : q === 'side_brow' ? 'BRW_Side' : q.replace(/^Eye_/, 'EYE_');
};
export function zip(files) {
	const E = new TextEncoder();
	const out = [];
	const dir = [];
	let at = 0;
	const d = new Date();
	const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
	const tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
	for (const [name, data] of files) {
		const n = E.encode(name);
		const u = typeof data === 'string' ? E.encode(data) : data;
		const c = crc(u);
		const h = new DataView(new ArrayBuffer(30));
		const q = new DataView(new ArrayBuffer(46));
		[
			[0, 0x04034b50, 4],
			[4, 20, 2],
			[6, 0x800, 2],
			[10, tm, 2],
			[12, dt, 2],
			[14, c, 4],
			[18, u.length, 4],
			[22, u.length, 4],
			[26, n.length, 2],
		].forEach(([o, v, s]) => (s === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
		[
			[0, 0x02014b50, 4],
			[4, 20, 2],
			[6, 20, 2],
			[8, 0x800, 2],
			[12, tm, 2],
			[14, dt, 2],
			[16, c, 4],
			[20, u.length, 4],
			[24, u.length, 4],
			[28, n.length, 2],
			[42, at, 4],
		].forEach(([o, v, s]) => (s === 4 ? q.setUint32(o, v, true) : q.setUint16(o, v, true)));
		out.push(new Uint8Array(h.buffer), n, u);
		dir.push(new Uint8Array(q.buffer), n);
		at += 30 + n.length + u.length;
	}
	const size = dir.reduce((a, b) => a + b.length, 0);
	const e = new DataView(new ArrayBuffer(22));
	e.setUint32(0, 0x06054b50, true);
	e.setUint16(8, files.length, true);
	e.setUint16(10, files.length, true);
	e.setUint32(12, size, true);
	e.setUint32(16, at, true);
	return new Blob([...out, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
}

const rigFile = m =>
	JSON.stringify(
		{
			about:
				'Bone names for other programs, chains for spring bones, and the clips. Names on the left are the ones in character.glb.',
			bones: Object.fromEntries(BODY.map(n => [n, NAMES[n]])),
			springs: m.rig.springs,
			clips: m.clipInfo,
		},
		null,
		1,
	);
export async function bundle(cfg, R, code, pic) {
	const m = await model(cfg, R);
	return zip([
		['character.glb', m.buf],
		['picture.png', new Uint8Array(await pic.arrayBuffer())],
		['code.txt', code],
		['rig.json', rigFile(m)],
		['read-me.txt', README(cfg, m)],
	]);
}
const README = (cfg, m) => `${cfg.name}

character.glb   Rigged model with ${m.clips} animations and ${m.tris.toLocaleString('en')} triangles. Metres, Y up, facing +Z, feet on the ground, T-pose.
picture.png     Portrait with a clear background.
rig.json        Bone names for Unity, Unreal, Godot, Mixamo and VRM, the chains that swing, and the speed of each walk.
code.txt        Paste into the creator to edit this character again.

Unity     In the Package Manager add glTFast (com.unity.cloud.gltfast), then drag character.glb into Assets. Click it and set Animation to Mecanim. For Humanoid clips from elsewhere, open the file in Blender first, export it as FBX and choose Rig, Humanoid.
Godot     Drag character.glb into the project. Clips ending in -loop repeat by themselves. For clips from elsewhere: double click the file, choose the Skeleton3D, Retarget, new BoneMap with SkeletonProfileHumanoid; the names are in rig.json.
Unreal    Drag character.glb into the Content Browser. Root and hips are where Unreal expects them; use an IK Retargeter for its own animations.
Blender   File, Import, glTF 2.0. Material Preview shows the colours. The figure arrives in its first idle clip; choose another one by name in the Action Editor. Blender does not repeat clips by itself. Face shapes are under Shape Keys of the mesh Face. An object called Icosphere is a helper that Blender adds itself, it can be ignored.

This kind of file was opened in Blender 5.0. The steps for Unity, Godot and Unreal are written down without having been tried.

Skeleton
Every character has the same ${BODY.length} body bones, first and in the same order, so a clip from one character plays on every other one. Only the hips also move from place to place: scale that by the height of the hips.
After them come chains named Hair_, Tail_, Ear_, Skirt_, Coat_, Dress_, Cape_ and Loose_. Most chains end in a bone called _end that carries nothing and only marks the tip. rig.json lists where every chain starts.
In the clips skirts, dresses and coat tails make way for the legs. Hair, tails, ears and capes stand still: give those chains to the spring bones or the cloth of your engine.

Face
All face shapes are on the one mesh called Face: ALL_ whole expressions, BRW_ brows, EYE_ eyes, MTH_ mouth. For speech use MTH_A, MTH_I, MTH_U, MTH_E and MTH_O.

Colours
All colours are on one picture inside the file. The anime light is not part of it. For that look put a toon material with two steps on the same picture.

Where it comes from
Bodies and the sample hair are based on pixiv's older VRoid sample models. The animations are based on Quaternius and Mesh2Motion. All of them are CC0: you may use and change them, also in a game you sell, without asking and without naming anybody.
`;
