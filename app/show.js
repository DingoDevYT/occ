import * as THREE from 'three';
const { sin, cos, exp, PI, abs, min, max } = Math;
const RAD = PI / 180;

const TAB = {
	body: { yaw: 0.32, roll: -4, pitch: 0.05 },
	face: { yaw: 0.24, roll: 5, pitch: 0.03 },
	hair: { yaw: 0.78, roll: -8, pitch: 0.1 },
	animal: { yaw: -0.55, roll: 7, pitch: 0.06 },
	head: { yaw: -0.6, roll: -9, pitch: 0.03 },
	top: { yaw: 0.5, roll: -7, pitch: 0.06 },
	legs: { yaw: -0.62, roll: 5, pitch: 0.12 },
	gear: { yaw: 0.86, roll: -9, pitch: 0.05 },
	vibe: { yaw: 0.3, roll: 8, pitch: 0.03, pose: 1 },
};
const BACK = { yaw: PI + 0.55, roll: 11, pitch: 0.1 };
const PAGE = {
	mouth: { yaw: 0.34, roll: 4, pitch: 0.02, zone: 'mouths', near: 2.5, mouth: 1 },
	eyeshape: { yaw: 0.16, roll: 7, pitch: 0.02 },
	eyes: { yaw: 0.16, roll: 7, pitch: 0.02 },
	sidelocks: { yaw: 1.0, roll: -8, pitch: 0.06 },
	shoes: { yaw: -0.7, roll: 8, pitch: 0.22 },
};
export const SHOTS = { TAB, BACK, PAGE };

// What the mouth does when a mouth or teeth are picked: [seconds, face shapes, seconds to get there]
const GRIN = { brw_joy: 0.45, eye_fun: 0.22, mth_joy: 0.82 };
const TEETH = { brw_joy: 0.4, eye_fun: 0.2, mth_joy: 1 };
const TALK = [
	[0, TEETH, 0.12],
	[1.5, GRIN, 0.1],
	[1.75, { mth_a: 0.85, eye_fun: 0.1 }, 0.09],
	[2.0, { mth_i: 0.8 }, 0.08],
	[2.25, { mth_o: 0.8 }, 0.08],
	[2.5, TEETH, 0.1],
	[3.4, null, 0.25],
];
const HAPPY = [
	[0, { brw_joy: 0.5, eye_fun: 0.3, mth_fun: 0.8 }, 0.12],
	[1.5, null, 0.3],
];

const N = 26;
const BURST = 54;
function motes() {
	const g = new THREE.InstancedBufferGeometry();
	const q = new THREE.PlaneGeometry(1, 1);
	g.index = q.index;
	g.setAttribute('position', q.attributes.position);
	g.setAttribute('uv', q.attributes.uv);
	const S = new Float32Array((N + BURST) * 4);
	for (let i = 0; i < S.length; i++) S[i] = Math.random();
	g.setAttribute('seed', new THREE.InstancedBufferAttribute(S, 4));
	const K = new Float32Array(N + BURST).fill(0, 0, N).fill(1, N);
	g.setAttribute('kind', new THREE.InstancedBufferAttribute(K, 1));
	g.instanceCount = N + BURST;
	const m = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: THREE.CustomBlending,
		blendSrc: THREE.OneFactor,
		blendDst: THREE.OneFactor,
		blendEquation: THREE.AddEquation,
		uniforms: {
			t: { value: 0 },
			b: { value: 9 },
			at: { value: new THREE.Vector3(0, 1, 0) },
			r: { value: 0.5 },
			size: { value: 0.02 },
			tall: { value: 1.6 },
			c0: { value: new THREE.Color('#fff') },
			c1: { value: new THREE.Color('#ffd83a') },
		},
		vertexShader: `attribute vec4 seed; attribute float kind; uniform float t, b, r, size, tall; uniform vec3 at; varying vec2 vU; varying float vA, vS; varying vec3 vC; uniform vec3 c0, c1;
void main() { vU = uv * 2. - 1.; float a = seed.x * 6.2832, s; vec3 p; if (kind < .5) { float life = fract(seed.y + t * (.035 + .03 * seed.z)); p = vec3(sin(a + t * .15 * (seed.w - .5)) * (.35 + .55 * seed.z) * tall * .5, life * tall * 1.15, cos(a) * .38 * tall * .5); p.x += sin(t * .7 + seed.w * 9.) * .03; vA = smoothstep(0., .15, life) * smoothstep(1., .75, life) * (.35 + .35 * sin(t * (1. + seed.z) + seed.x * 40.)); s = size * (.35 + .55 * seed.w); }
 else { float q = clamp(b / (.55 + .55 * seed.y), 0., 1.), e = 1. - pow(1. - q, 3.); vec3 d = normalize(vec3(cos(a), (seed.z - .35) * 1.6, sin(a) * .8)); p = at + d * r * (.55 + 1.25 * e * (.55 + .6 * seed.w)); p.y -= q * q * r * .28; vA = b > 8. ? 0. : smoothstep(0., .06, q) * (1. - smoothstep(.45, 1., q)); s = size * (.55 + 1.25 * seed.w) * (1. - .45 * q); }
 vS = seed.w; vC = mix(c0, c1, step(.45, seed.y)); vec4 v = viewMatrix * vec4(p, 1.); float w = seed.x * 3. + t * (seed.z - .5); vec2 o = position.xy; o = mat2(cos(w), sin(w), -sin(w), cos(w)) * o; v.xy += o * s * 2.; gl_Position = projectionMatrix * v; if (vA < .004) gl_Position = vec4(2., 2., 2., 1.); }`,
		fragmentShader: `varying vec2 vU; varying float vA, vS; varying vec3 vC; void main() { vec2 q = abs(vU); float d = q.x + q.y, star = smoothstep(.16, .0, q.x * q.y * 6. + max(q.x, q.y) * .10 - .02) * smoothstep(1., .5, max(q.x, q.y)), dia = smoothstep(.62, .50, d), soft = exp(-dot(vU, vU) * 5.) * .35, k = (vS > .55 ? star : dia) + soft; k *= smoothstep(1., .8, max(q.x, q.y)) * vA; if (k < .004) discard; gl_FragColor = vec4(vC * k * 1.5, k); }`,
	});
	const o = new THREE.Mesh(g, m);
	o.frustumCulled = false;
	o.renderOrder = 20;
	o.name = 'motes';
	return o;
}

export function directing(K) {
	// K: { view, S, scene, stage, hero(), life(), room(), busy(), colour(), still }
	const { view, S } = K;
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches || K.still;
	const M = motes();
	const U = M.material.uniforms;
	K.scene.add(M);
	let last = '';
	let roll = 0;
	let rv = 0;
	let to = 0;
	let burst = 9;
	let bump = 0;
	let seq = null;
	let st = 0;
	let mouthing = false;
	let wait = 0;
	view.near = 1;
	const face = (list, now) => {
		seq = list;
		st = 0;
		if (now) tick(0);
	};
	const tick = dt => {
		const h = K.hero();
		if (h) h.shows = !!seq;
		if (!seq) return;
		const a = st;
		st += dt;
		for (const [t, w, s] of seq)
			if ((t >= a && t < st) || (t === 0 && a === 0)) h?.express?.(w ? { w } : null, 1, s);
		if (st > seq.at(-1)[0]) {
			seq = null;
			if (h) h.shows = false;
		}
	};
	return {
		// the page has changed: a new angle, and a new stance to go with it
		shot(p, tab) {
			const q = p.rear
				? { ...BACK }
				: { ...(TAB[tab] || TAB.body), ...(PAGE[p.id] || PAGE[p.slot?.id] || {}) };
			const key = tab + '.' + p.id;
			if (still) q.roll = 0;
			to = q.roll;
			view.gp = q.pitch;
			view.gz = q.near || 1;
			if (q.zone && K.canMouth()) view.zone = q.zone;
			else view.gz = 1;
			view.gy = q.yaw + Math.round((view.yaw - q.yaw) / (PI * 2)) * PI * 2;
			mouthing = !!q.mouth;
			if (key === last) return;
			const first = !last;
			last = key;
			if (first || still) return;
			view.rush = 1;
			if (mouthing) {
				wait = 0.45;
				return;
			}
			const L = K.life();
			if (!L || S.move !== 'Idle' || L.mode !== 'idle' || !L.loop || !L.auto) return;
			if (q.pose) L.photo?.();
			else L.rest?.({ fade: 0.26 });
		},
		// something new was put on. zone: head, chest, legs, feet, full or mouth
		worn(zone) {
			if (zone === 'mouth') {
				face(TALK, 1);
				return;
			}
			if (still) return;
			const r = K.room();
			if (!r) return;
			const h = r.crown;
			const y = { head: h * 0.93, chest: h * 0.7, legs: h * 0.36, feet: h * 0.07 }[zone] ?? h * 0.55;
			U.at.value.set(0, y, 0);
			U.r.value = h * ({ head: 0.17, chest: 0.24, legs: 0.27, feet: 0.17 }[zone] ?? 0.36);
			burst = 0;
			bump = 1;
			if (!seq) face(HAPPY, 1);
		},
		// one picture further. Answers the tilt in radians
		step(dt) {
			if (K.held()) {
				K.stage.roll = roll;
				return roll;
			}
			const free = K.busy() || view.look;
			const goal = free ? 0 : to * RAD;
			rv += ((goal - roll) * 95 - rv * 12.5) * min(dt, 0.033);
			roll += rv * min(dt, 0.033);
			if (abs(goal - roll) < 1e-4 && abs(rv) < 1e-3) {
				roll = goal;
				rv = 0;
			}
			view.rush = max(0, (view.rush || 0) - dt * 1.8);
			bump *= exp(-dt * 5.5);
			view.near = 1 - bump * 0.045;
			burst += dt;
			U.b.value = burst;
			U.t.value = (U.t.value + dt) % 4000;
			const r = K.room();
			if (r) {
				U.tall.value = r.crown;
				U.size.value = r.crown * 0.017 * Math.sqrt(max(0.25, view.d / (r.crown * 2.6)));
			}
			const c = K.colour();
			if (c) U.c1.value.set(c);
			M.visible = !still || burst < 2;
			if (wait > 0 && (wait -= dt) <= 0) face(TALK, 1);
			if (mouthing && !seq && wait <= 0 && !still) wait = 4.5;
			tick(dt);
			K.stage.roll = roll;
			return roll + (still ? 0 : bump * 0.012);
		},
		leave() {
			mouthing = false;
			seq = null;
			K.hero()?.express?.(null);
		},
	};
}
