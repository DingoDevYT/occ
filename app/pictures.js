// The one recipe for small pictures of items, options and haircuts: figure, pose, light, camera and background
import * as THREE from 'three';
import { SLOTS, BLANK, clone } from './catalog.js';
import { CUTS, cut } from './haircuts.js';
import { measure, fit, bounds } from './camera.js';
import { G } from '../z/shade.js';
const V3 = THREE.Vector3;
const KIT =
	/^(furmark\d|eyemark|muzzle|beak|nosetip|teeth|tongue|whiskers|cheekfur|jowls|chinfur|browfur|forelock|mane|crest|gills|sideears)$/;
const BEAST = new RegExp('^(coat|headform)$|' + KIT.source);
const HEAD = /^(hair|hairset|fringe|sidelocks|backhair|hx\d|ears|clips)$/;
const BODYMARK = /^(forearms|arms|shins|gloves|socks|chest|belly|back|shoulders|hips)$/;
const PAIR = /^(rings|handwear|pawhands|gloves)$/;
export const SIZE = 144;
export function lights(s, map = 2048) {
	const sun = new THREE.DirectionalLight('#fff', 3);
	sun.castShadow = true;
	sun.shadow.mapSize.set(map, map);
	Object.assign(sun.shadow.camera, { left: -1.3, right: 1.3, top: 1.4, bottom: -1.3, near: 0.1, far: 10 });
	sun.shadow.normalBias = 0.014;
	sun.shadow.bias = -0.0004;
	sun.shadow.radius = 2.5;
	sun.at = p => {
		sun.target.position.set(p.x, p.y + 0.8, p.z);
		sun.position.copy(G.uSun.value).multiplyScalar(4).add(sun.target.position);
	};
	sun.at(new V3());
	s.add(sun, sun.target);
	return sun;
}

// what to show A neutral figure for one slot, and how to look at it
export function recipe(slot, { crop = '', rear = false, style = '' } = {}) {
	const beast = BEAST.test(slot);
	const kit = KIT.test(slot) || (slot === 'headform' && style === 'critter');
	const solo = !beast && !HEAD.test(slot);
	const c = clone(BLANK);
	const onBody = /^furmark/.test(slot) && BODYMARK.test(style);
	Object.assign(c, { blank: 0, suit: '#8d8fa0', skin: { c: ['#e9dcd2'] }, brow: '#6b7086', lash: '#3a3f52' });
	c.eyes = {
		...c.eyes,
		c: kit ? ['#3a8a7a', '#c8ffe8'] : ['#4a86c0', '#bfe8ff'],
		pupil: 'round',
		style: 'clear',
		shine: 'two',
	};
	if (HEAD.test(slot)) {
		c.hair.c = c.hair.c.map((q, i) => ['#8a90aa', '#8a90aa', '#5b6180', '#6b7086', '#e8a24a'][i] || q);
		if (!/^hair(set)?$/.test(slot)) {
			if (slot !== 'backhair')
				c.backhair.s =
					/^hx/.test(slot) && /pony|bun|braid|twin|drill|loop|side|knot|puff|tail/.test(style)
						? 'up'
						: 'tapered';
			if (slot !== 'fringe') c.fringe.s = 'choppy';
		}
	}
	const lit = /^(hscreen|heyes|hmouth)$/.test(slot);
	if (lit) {
		c.wholehead.s = 'face';
		c.wholehead.c = slot === 'hscreen' ? ['#c9d0e4', '#5b6180'] : ['#2c3040', '#5b6180'];
		if (slot !== 'heyes') {
			c.heyes.s = 'round';
			c.heyes.c = slot === 'hscreen' ? ['#7ae6ff', '#eaffff'] : ['#8a6a34', '#8a6a34'];
			if (slot === 'hmouth') c.heyes.o.glow = -1;
		}
	}
	if (kit) {
		c.kind = 'petit';
		c.coat.s = 'plain';
		c.coat.c = ['#c98a5a', '#fff2e0', '#6a4030', '#fff2e0'];
		c.headform.s = 'critter';
		c.headform.c = ['#3a2a2c', '#c8505a', '#c98a5a', '#2a262c'];
	} else if (slot === 'headform') {
		c.coat.s = 'plain';
		c.coat.c = ['#b9a48f', '#f1e4d4', '#5b4a40', '#b9a48f'];
	}
	return {
		c,
		zone: onBody || solo ? 'full' : /^(hx\d|sidelocks|backhair)$/.test(slot) ? 'locks' : 'crown',
		item: lit ? 'wholehead' : solo ? slot : null,
		crop: crop || (PAIR.test(slot) ? 'one' : ''),
		yaw: lit
			? 0.3
			: slot === 'clipped' && style === 'patch'
				? -0.9
				: slot === 'backhair' || rear || (style === 'back' && onBody)
					? 2.6
					: crop === 'heel'
						? 1.5
						: crop === 'toe'
							? 0.1
							: crop === 'top' || crop === 'low'
								? 0.2
								: /^(muzzle|beak|nosetip|teeth|tongue)$/.test(slot)
									? 0.7
									: /^(furmark\d|eyemark|fringe)$/.test(slot)
										? 0.22
										: /^hx/.test(slot)
											? 0.75
											: 0.45,
	};
}
// Options that read better as a word or a number than as a picture
const WORDS = /^(detail|stitchc|stud|streaks|count\d*|xtread\d*|side\d*|one|single|ring|gs|at\d*|tens|ones)$/;
// Checked by eye: at tile size these pictures cannot be told apart
const ALIKE =
	/^(hair-two|legs-trimk|legs-wear|top-trimk|top-wear|outer-wear|shoes-xheelShape|shoes-xheelShape3)$/;
export const shown = (s, o) => o.t === 'pick' && !o.pic && !WORDS.test(o.k) && !ALIKE.test(s.id + '-' + o.k);
export const crops = k =>
	/^(neck|collar|lapel|hood)$/.test(k)
		? 'top'
		: /^pendant/.test(k)
			? 'low'
			: /^xheel/.test(k)
				? 'heel'
				: /^xtoe/.test(k)
					? 'toe'
					: '';
export const optKey = (s, o, v) => `opt-${s.id}-${o.k}.${v}`;
// The style an option is shown on, when nobody is wearing one: the first it belongs to
export const optStyle = (s, o) => {
	const l = Object.keys(s.styles).filter(k => k !== 'none');
	return (o.for || []).find(k => l.includes(k)) || (s.def.s !== 'none' ? s.def.s : l[0]);
};
// Garments use the light colours of the rest of the sheet, so folds, trims and shapes can be seen
const TINT = {
	top: ['#eceef6', '#5a6180', '#c4c8d8', '#eceef6', '#ff5a3c', '#b9bdca'],
	outer: ['#6f7fd0', '#2b2e3e', '#4a5590', '#eceef6', '#ff5a3c', '#d4d8e4'],
	legs: ['#6f7fd0', '#4a5590', '#4a5590', '#8f9ce0', '#eceef6', '#d4d8e4'],
	shoes: ['#c98a5a', '#eceef6', '#5a3424', '#a86a42', '#eceef6', '#d4d8e4'],
};
export const wearing = (c, s, style, o, v) => {
	c[s.id].s = style;
	const g = (o && TINT[s.id]) || s.sug?.(style, c);
	if (g) c[s.id].c = c[s.id].c.map((q, i) => g[i] ?? q);
	if (o) {
		if (o.on) c[s.id].o[o.on[0]] = o.on[1][0];
		c[s.id].o[o.k] = v;
	}
};
// Three slots hold the same markings, so they share one set of pictures
export const picKey = (s, k) => (/^furmark[23]$/.test(s.id) ? 'furmark1' : s.pics || s.id) + '.' + k;

export const ownStyle = (id, k) =>
	KIT.test(id) ||
	PAIR.test(id) ||
	/^(fringe|sidelocks|backhair|hx1)$/.test(id) ||
	(id === 'headform' && k === 'critter') ||
	(id === 'clipped' && k === 'patch');
// Every picture drawn with this recipe: [key, slot, change, how to look]
export const extraJobs = () => [
	...SLOTS.filter(s => !/^(hx|furmark)[23]$/.test(s.id)).flatMap(s =>
		Object.keys(s.styles)
			.filter(k => k !== 'none' && ownStyle(s.id, k))
			.map(k => [picKey(s, k), s.id, c => wearing(c, s, k), { rear: s.rear, style: k }]),
	),
	...Object.keys(CUTS).map(k => ['hairset.' + k, 'hairset', c => cut(c, k), {}]),
	...SLOTS.filter(s => !/^(hx|furmark)[23]$/.test(s.id)).flatMap(s =>
		s.opts
			.filter(o => shown(s, o))
			.flatMap(o =>
				o.l.map(([v]) => [
					optKey(s, o, v),
					s.id,
					c => wearing(c, s, optStyle(s, o), o, v),
					{ crop: crops(o.k), rear: s.rear, style: optStyle(s, o) },
				]),
			),
	),
];

// how to draw it
export async function pose(L) {
	await L.play('idle-a', { fade: 0, loop: true });
	L.auto = false;
	for (let i = 0; i < 20; i++) L.update(1 / 30, null);
}
// Places the camera and leaves only the item visible
export function frame(h, o, w, H) {
	h.group.rotation.y = o.yaw ?? 0.35;
	h.group.updateMatrixWorld(true);
	h.frame(0);
	const lens = /^(eyes|noses|mouths|earside|heads|crown|locks)$/.test(o.zone) ? 8 : 24;
	const cam = new THREE.PerspectiveCamera(lens, w / H, 0.1, 40);
	const f = fit(
		measure(h),
		o.zone || 'bust',
		{ w, h: H, l: w * 0.04, r: w * 0.04, t: H * 0.05, b: H * 0.04 },
		lens,
	);
	const y = f.y + f.lift * f.d;
	cam.position.set(f.x || 0, y + (lens < 24 ? 0 : f.d * 0.04), f.d);
	cam.lookAt(f.x || 0, y, 0);
	let vis = null;
	if (o.item) {
		const own = h.meshes.filter(
			m => m.userData.key === o.item || (/^paw/.test(o.item) && /^limb/.test(m.userData.key)),
		);
		if (own.length) {
			for (const m of h.meshes) m.visible = own.includes(m);
			const one = /^(one|toe)$/.test(o.crop);
			const B = bounds(h, one && (v => v.x > 0));
			const tall = B.max.y - B.min.y;
			if (o.crop === 'top') B.min.y = B.max.y - tall * 0.42;
			if (o.crop === 'low') B.max.y = B.min.y + tall * 0.5;
			if (o.crop === 'heel') B.max.y = Math.min(B.max.y, B.min.y + 0.15);
			const c = B.getCenter(new V3());
			const z = B.getSize(new V3());
			const D =
				(Math.max(
					o.crop === 'top' ? Math.min(z.x, z.y * 1.3) : z.x,
					z.y,
					z.z * 0.5,
					o.crop === 'one' ? 0.016 : 0.03,
				) *
					0.56) /
					Math.tan((12 * Math.PI) / 180) +
				z.z / 2;
			cam.near = 0.01;
			cam.far = 12;
			cam.updateProjectionMatrix();
			cam.position.set(
				c.x,
				c.y + D * (o.crop === 'toe' ? 0.85 : 0.1),
				c.z + D * (o.crop === 'toe' ? 0.7 : 1),
			);
			cam.lookAt(c);
			vis = h.meshes.map(m => m.visible);
		}
	}
	h.cam = cam;
	const again = () => {
		if (vis)
			h.meshes.forEach((m, i) => {
				m.visible = vis[i];
			});
	};
	h.frame(0);
	again();
	return { cam, again };
}
export function backdrop(g, x, y, w, h) {
	const q = g.createLinearGradient(0, y, 0, y + h);
	q.addColorStop(0, '#5a6178');
	q.addColorStop(1, '#3a3f52');
	g.fillStyle = q;
	g.fillRect(x, y, w, h);
}
