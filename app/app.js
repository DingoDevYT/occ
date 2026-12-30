import * as THREE from 'three';
import { source, H, BASE } from '../z/avatar.js';
import { loadClips } from '../z/motion.js';
import { Stage, G } from '../z/shade.js';
import { Life, PERSONA } from '../z/life.js';
import { ready, startStage, onPage } from '../z/warm.js';
import { breathe } from '../z/memo.js';
import { layFace, layBuild, vary } from './species.js';
import { KITSLOTS } from '../z/muzzle.js';
import './parts.js';
import {
	KINDS,
	SLOTS,
	SHAPE,
	FACE,
	FRAMES,
	BODIES,
	SCENES,
	PALETTE,
	SKINS,
	X,
	petit,
	of,
	clone,
	clean,
	DEFAULT,
	BLANK,
} from './catalog.js';
import { make, paint, relook, irisOf, bodyLook, tallness } from './config.js';
import { clearAway } from '../z/canvas.js';
import { dabble } from '../z/makeup.js';
import { anyFace } from './readyfaces.js';
import { panel, read, write } from './panel.js';
import { screens } from './screens.js';
import { placing } from './place.js';
import { striping } from './strips.js';
import { shaping } from './solids.js';
import { paneling } from './panelpage.js';
import { hold as standStill } from './workpose.js';
// two tools for the hands: the first that says a touch is its own gets it. a: strips, b: placed items
const both = (a, b) => ({
	a,
	b,
	ITEMS: b.ITEMS,
	add: b.add,
	choose: b.choose,
	page: b.page,
	dock: b.dock,
	down: e => a.down(e) || b.down(e),
	move: e => {
		const x = a.move(e);
		return b.move(e) || x;
	},
	up: e => {
		const x = a.up(e);
		return b.up(e) || x;
	},
	wheel: e => a.wheel?.(e) || b.wheel(e),
	key: e => a.key(e) || b.key(e),
	tap: (x, y) => a.tap(x, y) || b.tap(x, y),
	handles() {
		a.handles();
		b.handles();
	},
	lens() {
		a.lens();
		b.lens();
	},
	refresh() {
		a.refresh();
		b.refresh();
	},
	get held() {
		return a.held || b.held;
	},
	get sel() {
		return b.sel;
	},
});
import * as EMOTES from '../z/emotes.js';
import { GOES } from '../z/hairstyles.js';
import { ITEMS, SPOTS } from '../z/placed.js';
import { measure, fit, touch } from './camera.js';
import { lights, recipe, pose, frame as aimAt, backdrop, SIZE } from './pictures.js';
export { lights };
import { iconPic } from './drawn.js';
import { shapeOf } from './icons.js';
import { looks as ready_, SETS } from './looks.js';
import { TABS, pagesOf } from './find.js';
import { icon } from './icons.js';
import { studio } from './designer.js';
import { store, encode, decode } from './store.js';
import { twin } from './twin.js';
import { directing } from './show.js';
import { tidy } from '../z/sides.js';
// Face shapes are optional: without them the Face tab still has its plain choices and sliders
X.features ||= await import('../z/features.js').then(
	m => m.FEATURES,
	e => (console.warn('no face shapes', e.message), {}),
);
clearAway(document.body);
const $ = id => document.getElementById(id);
const root = document.documentElement;
const V3 = THREE.Vector3;
const el = (t, p = {}, ...k) => {
	const e = document.createElement(t);
	for (const a in p) {
		if (a.startsWith('on')) e.addEventListener(a.slice(2), p[a]);
		else if (a in e && !/^(list|form|style)$/.test(a)) e[a] = p[a];
		else e.setAttribute(a, p[a]);
	}
	e.append(...k.flat().filter(x => x != null));
	return e;
};
const ICON = { bin: icon('bin') };
for (const [id, i] of [
	['undo', 'undo'],
	['redo', 'redo'],
	['crewx', 'close'],
])
	$(id).innerHTML = icon(i);
for (const [id, i] of [
	['new', 'plus'],
	['random', 'random'],
	['seek', 'find'],
	['go', 'walk'],
	['tl', 'tleft'],
	['kind', 'shuffle'],
	['tr', 'tright'],
	['veil', 'eye'],
	['past', 'before'],
])
	$(id).insertAdjacentHTML('afterbegin', icon(i));
let tt;
const toast = (m, ms = 2600) => {
	const t = $('toast');
	const on = $('crew').open ? $('crew') : $('stage');
	if (t.parentNode !== on) on.append(t);
	t.textContent = m;
	t.classList.add('on');
	clearTimeout(tt);
	tt = setTimeout(() => t.classList.remove('on'), ms);
};
const press = (box, on) => {
	for (const b of box.children) b.setAttribute('aria-pressed', !!on(b));
};

// stage
let R;
let st;
let scene;
let cam;
let hero;
let life;
let roam = null;
const view = {
	yaw: -0.9,
	gy: 0.32,
	pitch: 0.05,
	gp: 0.05,
	z: 1,
	gz: 1,
	y: 0.6,
	d: 5,
	x: 0,
	py: 0,
	zone: 'full',
	box: { w: 1, h: 1, l: 0, r: 0, t: 0, b: 0 },
};

var SH = null;
function boot3d() {
	R = new THREE.WebGLRenderer({
		canvas: $('view'),
		antialias: false,
		alpha: true,
		powerPreference: 'high-performance',
	});
	R.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
	R.shadowMap.enabled = true;
	R.shadowMap.type = THREE.PCFSoftShadowMap;
	st = new Stage(R);
	startStage(R, st);
	scene = new THREE.Scene();
	scene.sun = lights(scene);
	cam = new THREE.PerspectiveCamera(24, 1, 0.2, 40);
	onPage({ R, stage: st, scene, cam });
	const f = new THREE.Mesh(
		new THREE.PlaneGeometry(6, 6),
		new THREE.ShadowMaterial({ color: '#05060a', opacity: 0.42, depthWrite: false }),
	);
	f.rotation.x = -Math.PI / 2;
	f.position.y = -0.001;
	f.receiveShadow = true;
	f.renderOrder = -1;
	scene.add(f);
	st.deco = 1;
	SH = directing({
		view,
		S,
		scene,
		stage: st,
		hero: () => hero,
		life: () => life,
		room: () => room,
		busy: () => !!(view.calm || design?.on || (SC?.now && SC.now !== 'start') || PL?.sel),
		held: () => !!(view.finger || PL?.held),
		colour: () => st.bg?.[2],
		canMouth: () => !S.cfg.hide?.mouth && !(S.cfg.wholehead?.s && S.cfg.wholehead.s !== 'none'),
	});
	new ResizeObserver(() => {
		size();
		design?.resize();
	}).observe($('stage'));
	size();
}
function size() {
	const s = $('stage').getBoundingClientRect();
	if (!s.width || !s.height) return;
	const q = id => {
		const r = $(id).getBoundingClientRect();
		return r.width ? r : null;
	};
	const l = q('left');
	const r = q('right');
	const gr = q('grow');
	const h = document.querySelector('header').getBoundingClientRect();
	view.box = {
		w: s.width,
		h: s.height,
		l: l ? l.right - s.left + 4 : 10,
		r: r ? s.right - r.left + 4 : 10,
		t: h.height ? h.bottom - s.top + 4 : 10,
		b: (gr ? 24 : 14) + (view.lap || 0) + (view.lift || 0),
	};
	R.setSize(s.width, s.height, false);
	for (const c of [cam, roam?.cam])
		if (c) {
			c.aspect = s.width / s.height;
			c.updateProjectionMatrix();
		}
	place(true);
}
// Framing
let room = null;
let seat = null;
function place(force) {
	if (!room || (view.keep && !force && seat?.zone === view.zone)) return;
	const f = fit(room, view.zone, view.box, cam.fov);
	if (
		!force &&
		seat?.zone === view.zone &&
		f.d <= seat.d * 1.005 &&
		f.d > seat.d * 0.84 &&
		Math.abs(f.y - seat.y) < room.hh * 0.04
	)
		return;
	seat = { ...f, zone: view.zone };
}
const gauge = h => {
	if (hero !== h) return;
	h.group.updateMatrixWorld(true);
	room = measure(h);
	room.head = h.av.bones[H('C_Head')]?.getWorldPosition(new V3());
	place();
};
const CLOSEUP = /^(face|head|heads|eyes|mouths|noses|earside|crown)$/;
const headNow = new V3();
function aim(dt) {
	if (!hero || !room) return;
	if (seat?.zone !== view.zone) place(true);
	const tilt = SH ? SH.step(dt) : 0;
	const k =
		view.finger || PL?.held
			? 0
			: 1 - Math.exp(-dt * (7 + 5 * (view.rush || 0))); /* finger: one is drawing on the figure */
	const d = seat.d * view.gz * (view.near || 1) * (1 + Math.abs(tilt) * 0.45);
	const py = view.py * room.hh;
	view.d += (d - view.d) * k;
	const to = typeof view.look === 'function' ? view.look() : view.look;
	const kl = to && view.lock ? 1 : k;
	let hx = 0;
	let hy = 0;
	if (!to && room.head && CLOSEUP.test(view.zone) && !view.calm && !PL?.sel && !SC?.now) {
		hero.av.bones[H('C_Head')].getWorldPosition(headNow);
		hy = Math.max(-0.3, Math.min(0.3, headNow.y - room.head.y));
		hx = Math.max(-0.15, Math.min(0.15, headNow.x)) * 0.8;
	}
	/* close up the picture follows the head */ view.y += ((to ? to[1] : seat.y + py + hy) - view.y) * kl;
	view.sx = (view.sx || 0) + ((to ? to[0] : hx) - (view.sx || 0)) * kl;
	view.yaw += (view.gy - view.yaw) * k;
	view.pitch += (view.gp - view.pitch) * k;
	view.x += (seat.side - view.x) * k;
	const y = view.y + seat.lift * view.d;
	const x = view.x * view.d + view.sx;
	cam.position.set(x, y + Math.sin(view.pitch) * view.d, Math.cos(view.pitch) * view.d);
	cam.lookAt(x, y, 0);
	if (tilt) cam.rotateZ(tilt);
	hero.group.rotation.y = view.yaw;
}
const FULL = Math.min(devicePixelRatio || 1, 2);
const LOOKS = [
	[2, FULL],
	[1, FULL],
	[1, Math.min(FULL, 1.5)],
	[0, Math.min(FULL, 1.5)],
];
let last = 0;
let slow = 0;
let n = 0;
let step0 = 0;
let was = 0;
let rest = 0;
const looks = i => {
	step0 = i;
	st.quality?.(LOOKS[i][0]);
	R.setPixelRatio(LOOKS[i][1]);
	size();
	slow = n = 0;
};
function tune(ms) {
	if (document.hidden || ms > 250) {
		slow = n = 0;
		return;
	}
	slow = slow ? slow * 0.94 + ms * 0.06 : ms;
	if (++n < 70 || performance.now() < rest) return;
	n = 0;
	if (was) {
		if (slow > was * 0.87) {
			rest = performance.now() + 60000;
			was = 0;
			looks(0);
			return;
		}
		was = 0;
	}
	if (slow > 23 && step0 < LOOKS.length - 1) {
		was = slow;
		looks(step0 + 1);
	}
}
// A fault in one part must not freeze the whole page: it is reported once and drawing goes on
const broke = new Set();
function frame(t) {
	const raw = t - last;
	last = t;
	const dt = Math.min(0.05, Math.max(0, raw / 1000));
	tune(raw);
	G.uTime.value = (t / 1000) % 1000;
	if (roam) {
		roam.update(dt);
		st.render(roam.scene, roam.cam);
		return;
	}
	if (!hero) return;
	aim(dt);
	try {
		if (!PL?.held && !view.still) ((hero.hold ||= standStill), life.update(dt, cam), view.lock && aim(0));
	} catch (e) {
		if (!broke.has(e.message)) {
			broke.add(e.message);
			console.error(e);
		}
	}
	st.render(scene, cam);
	SC?.handles();
	PL?.handles();
	PL?.lens();
}

// state
const S = {
	cfg: clone(DEFAULT),
	id: null,
	run: 0,
	hist: [],
	at: -1,
	tab: 'body',
	panel: {},
	edited: false,
	move: 'Idle',
	hidden: new Set(),
	first: null,
	past: false,
	twin: null,
	tips: false,
};
// What is on screen: the character, without anything hidden for a moment, or how it looked before
const shown = () => {
	if (S.past && S.first) return clone(S.first);
	const aside = S.aside && !roam && SC?.now == null ? S.aside : [];
	if (!S.hidden.size && !aside.length && !S.bare) return S.cfg;
	const c = clone(S.cfg);
	if (S.bare) for (const k of ['strips', 'placed', 'shapes']) delete c[k];
	for (const id of [...S.hidden, ...aside]) c[id].s = 'none';
	return c;
}; // aside: clothes that make room while marks go on the skin
let need = 0;
let busyBuild = false;
const show = () => {
	need = 1;
	build();
};
const tint = () => {
	if (need || busyBuild || !hero) return show();
	paint(hero, shown()).catch(show);
};
const look = c => {
	const s = SCENES[c.scene] || SCENES[0];
	st.back(...s[1]);
	$('stage').style.background = s[1][0];
};
async function build() {
	if (busyBuild) return;
	busyBuild = true;
	try {
		while (need) {
			need = 0;
			const c = clone(shown());
			if (hero && (await relook(hero, c))) {
				mood();
				grip(life, c);
				continue;
			}
			const h = await make(c);
			h.made = c;
			h.cam = cam;
			h.group.scale.setScalar(tallness(c));
			await ready(R, st, scene, cam, h.group);
			await swap(h, c);
		}
	} catch (e) {
		console.error(e);
		failed(e, shown());
		toast('That part could not be built. Undo to go back.');
	}
	busyBuild = false;
	if (need) build();
}

async function failed(e, c) {
	try {
		const l = read('oc-failed', []);
		const code = await encode(clone(c));
		if (l[0]?.code !== code)
			write(
				'oc-failed',
				[
					{
						code,
						why: String(e?.message || e).slice(0, 160),
						at: String(e?.stack || '')
							.split('\n')
							.slice(1, 4)
							.map(q => q.trim().replace(/https?:\/\/[^/]*\//, ''))
							.join(' < '),
						t: Date.now(),
					},
					...l,
				].slice(0, 5),
			);
	} catch {}
}

const mood = () => {
	const c = shown();
	const s = hero.springs;
	const v = c.flow || 0;
	life.setPersona(c.persona);
	if (s) s.amount = v < 0 ? 1 + v : 1 + v * 0.9;
};
async function swap(h, c) {
	const L = new Life(h, c.persona);
	const old = hero;
	const was = life;
	if (was) await L.adopt(was);
	else await L.go('idle', { fade: 0 });
	L.auto = S.move === 'Idle';
	grip(L, c);
	h.group.rotation.y = view.yaw;
	scene.add(h.group);
	hero = h;
	life = L;
	mood();
	if (old) {
		old.group.removeFromParent();
		drop(old);
	}
	design.dress();
	if (!old) h.frame(0);
	gauge(h);
	kit.under?.check();
	if (!old && seat) Object.assign(view, { d: seat.d * 1.12, y: seat.y, x: seat.side });
	setTimeout(() => gauge(h), 600);
	if (SC?.now === 'start' && old) L.photo?.();
	else if (S.wore && old) {
		L.wear?.(S.wore);
		SH?.worn(S.wore);
	}
	S.wore = null;
}
export const drop = h => {
	h.dispose
		? h.dispose()
		: h.root.traverse(m => {
				if (m.isMesh) {
					m.geometry.dispose();
					m.material.dispose();
				}
			});
	h.av.skel.dispose();
};
const draft = (c = S.cfg, edited = S.edited) => store.saveDraft({ cfg: c, id: S.id, edited, first: S.first });
// Which character a step belongs to: r
let runs = 0;
const firsts = {};
const opened = c => {
	firsts[S.run] = S.first = c;
};
const named = id => {
	const end = k => ',"id":' + JSON.stringify(k) + ',"r":' + S.run + '}';
	const a = end(S.id);
	const b = end(id);
	S.hist = S.hist.map(j => (j.endsWith(a) ? j.slice(0, -a.length) + b : j));
	S.id = id;
};
const step1 = (c = S.cfg) => JSON.stringify({ c, id: S.id, r: S.run });
function commit(quiet) {
	tidy(S.cfg, SLOTS);
	const j = step1();
	if (S.past) {
		S.past = false;
		show();
	}
	if (j !== S.hist[S.at]) {
		S.hist = S.hist.slice(0, S.at + 1);
		S.hist.push(j);
		if (S.hist.length > 100) S.hist.shift();
		S.at = S.hist.length - 1;
		if (!quiet) S.edited = true;
		$('toast').classList.remove('on');
	}
	if (!draft() && !quiet && !S.warned) {
		S.warned = true;
		toast(
			'This browser is not keeping your work. Save it to your crew or copy the code before you leave.',
			6000,
		);
	}
	tools();
}
const tools = () => {
	{
		const b = $('kind');
		const to = KINDS.find(q => q[0] !== S.cfg.kind)[1];
		b.querySelector('span').textContent = to;
		b.setAttribute('aria-label', 'Turn this character into the ' + to + ' figure');
	}
	$('undo').disabled = S.at < 1;
	$('redo').disabled = S.at >= S.hist.length - 1;
	const s = PN?.cur?.slot;
	const on = s && S.cfg[s.id].s !== 'none';
	const off = on && S.hidden.has(s.id);
	const v = $('veil');
	v.hidden = !on;
	v.setAttribute('aria-pressed', !!off);
	v.querySelector('span').textContent = off ? 'Show' : 'Hide';
	v.setAttribute(
		'aria-label',
		(off ? 'Show ' : 'Hide ') + (s ? s.name.toLowerCase() : 'this part') + (off ? ' again' : ' for a moment'),
	);
	const p = $('past');
	p.hidden = !S.past && (!S.first || JSON.stringify(S.first) === JSON.stringify(S.cfg));
	p.setAttribute('aria-pressed', S.past);
	p.querySelector('span').textContent = S.past ? 'Now' : 'Before';
};
const edit = (fn, how = 'build') => {
	fn(S.cfg);
	tidy(S.cfg, SLOTS);
	how === 'tint'
		? tint()
		: how === 'marks'
			? need || busyBuild || !hero?.remark
				? show()
				: hero.remark(bodyLook(S.cfg))
			: how === 'look'
				? look(S.cfg)
				: show();
	commit();
};
// Puts another character on. try: only to look at, nothing is kept yet
const wearIt = cfg => {
	S.hairAuto = null;
	S.hidden.clear();
	S.past = false;
	S.cfg = clean(cfg);
	look(S.cfg);
	show();
	$('name').value = S.cfg.name;
};
const preview = (cfg, id = null) => {
	wearIt(cfg);
	S.id = id;
};
function begin(cfg) {
	S.hairAuto = null;
	S.id = null;
	S.run = ++runs;
	S.twin = null;
	S.tips = false;
	opened(clone((S.cfg = clean(cfg))));
	commit();
	S.edited = false;
}
function put(cfg, id = null, msg) {
	wearIt(cfg);
	S.id = id;
	S.run = ++runs;
	S.twin = null;
	S.tips = false;
	opened(clone(S.cfg));
	S.edited = false;
	commit(true);
	SC.close();
	if (msg) toast(msg);
}
function step(d) {
	const j = S.hist[S.at + d];
	if (!j || SC.now === 'start') return;
	S.at += d;
	const q = JSON.parse(j);
	S.cfg = q.c;
	S.id = q.id;
	if (q.r !== S.run) {
		S.run = q.r;
		S.first = firsts[q.r] || clone(S.cfg);
	}
	S.past = false;
	S.edited = true;
	for (const id of [...S.hidden]) if (S.cfg[id].s === 'none') S.hidden.delete(id);
	look(S.cfg);
	show();
	$('toast').classList.remove('on');
	if (SC.now === 'find') SC.find();
	else if (SC.now === 'locks') SC.refresh();
	else {
		PL.refresh();
		PN.draw(true);
	}
	$('name').value = S.cfg.name;
	draft();
	tools();
}

// moves
export const MOVES = [
	['Idle'],
	['Walk'],
	['Run'],
	['Wave', 'wave'],
	['Laugh', 'laugh'],
	['Think', 'think'],
	['Cheer', 'cheer'],
	['Shrug', 'shrug'],
	['Point', 'point'],
	['Bow', 'bow'],
	['Clap', 'clap'],
	['Peace', 'peace'],
	['Surprise', 'surprise'],
	['Angry', 'angry'],
	['Cry', 'cry'],
	['Salute', 'salute'],
	['Dab', 'dab'],
	['Stretch', 'stretch'],
	['Shiver', 'shiver'],
	['Sit', 'sit'],
	['Dance', 'dance'],
	['Kick', 'kick-spin'],
	['Punch', 'punch-cross'],
	['Backflip', 'backflip'],
	['Float', 'levitate-idle'],
];
const lit = () => {
	const g = $('moves');
	if (g) press(g, b => b._k === S.move);
};
// Eight still poses, for any personality. The engine picks the version that suits a skirt
export const POSES = [
	['cool', 'Two-finger salute'],
	['cheerful', 'Peace'],
	['shy', 'Hands to chin'],
	['proud', 'Welcome'],
	['sleepy', 'Asleep'],
	['chaotic', 'On one leg'],
	['elegant', 'Hand in hair'],
	['grumpy', 'Arms folded'],
].filter(([k]) => EMOTES.REACT?.photo?.[k]); // only those the clips really have
const grip = (L, c) => {
	for (const s of ['L', 'R']) L?.hold?.(s, c.hands?.[s] || '');
}; // the picked hands, for the page and for pictures
const strike = (L, k, o) =>
	L.pose ? L.pose(k, o) : L.play(EMOTES.REACT.photo[k], { fade: 0.3, loop: true, ...o });
export function hold(k) {
	S.move = 'pose.' + k;
	lit();
	if (!life) return;
	life.auto = false;
	view.gy = 0.32 + Math.round((view.yaw - 0.32) / 6.2832) * 6.2832;
	strike(life, k);
}
export function move(n) {
	S.move = n;
	const m = MOVES.find(q => q[0] === n);
	lit();
	if (!life) return;
	life.auto = n === 'Idle';
	view.gy = (n === 'Walk' || n === 'Run' ? 0.75 : 0.32) + Math.round((view.yaw - 0.32) / 6.2832) * 6.2832;
	(m[1] ? life.play(m[1], { fade: 0.22, then: 'idle' }) : life.go(n.toLowerCase(), { fade: 0.22 })).then(
		d => {
			if (!life.loop && !life.passing) {
				const was = life;
				setTimeout(() => {
					if (S.move === n && life === was) {
						S.move = 'Idle';
						life.auto = true;
						lit();
					}
				}, d * 1000);
			}
		},
	);
}
async function walk() {
	const b = $('go');
	b.disabled = true;
	try {
		const { Roam } = await import('./roam.js');
		roam = await Roam.make(S.cfg, st, R);
		root.classList.add('roam');
		$('hud').hidden = false;
		size();
		toast(
			matchMedia('(hover:hover) and (pointer:fine)').matches && !navigator.maxTouchPoints && innerWidth > 799
				? 'WASD to move, space to jump, F to kick'
				: 'Drag the scene to look around',
			3200,
		);
	} catch (e) {
		console.error(e);
		roam = null;
		look(S.cfg);
		toast('Walk around could not start. Try again.');
	}
	b.disabled = false;
}
$('go').onclick = walk;
$('leave').onclick = () => {
	const r = roam;
	roam = null;
	root.classList.remove('roam');
	$('hud').hidden = true;
	look(S.cfg);
	r?.dispose();
	size();
};

// panel and design studio One frame drawn off to the side, for flat pictures of garment parts
const snap = (sc, cm, n) => shot(sc, cm, n, n, { clear: true });

let pst = null;
const shot = (sc, cm, w, h, o = {}) => {
	pst ||= new Stage(R);
	if (o.back) pst.back(...o.back);
	const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
	const px = new Uint8Array(w * h * 4);
	const im = new ImageData(w, h);
	const d = im.data;
	pst.render(sc, cm, { clear: o.clear, size: [w, h], out: t });
	R.readRenderTargetPixels(t, 0, 0, w, h, px);
	R.setRenderTarget(null);
	t.dispose();
	if (w * h > 3e5) pst.free();
	for (let y = 0; y < h; y++) d.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
	if (o.clear)
		for (let i = 0; i < d.length; i += 4) {
			const a = d[i + 3];
			if (a && a < 255) for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, (d[i + c] * 255) / a);
		}
	const cv = el('canvas', { width: w, height: h });
	cv.getContext('2d').putImageData(im, 0, 0);
	return cv;
};
const lay = (c, slot, list, print) => {
	if (slot === 'face') c.paint = list;
	else {
		c[slot].d = list;
		if (print) c[slot].o.g = 'none';
	}
};
const kit = {
	ask: (...a) => ask(...a),
	el,
	$,
	S,
	edit,
	commit,
	tint,
	show,
	toast,
	press,
	view,
	root,
	lights,
	snap,
	bodyLook,
	size: () => size(),
	move,
	MOVES,
	hold,
	POSES,
	canHold: !!Life.prototype.hold,
	hero: () => hero,
	life: () => life,
	box: $('studio'),
	optsOf: id => of(id)?.opts,
	settle(s, k, q, old) {
		if (/^(fringe|sidelocks|backhair)$/.test(s.id) && q.headform.s === 'none' && q.wholehead.s === 'none') {
			const now = was =>
				['fringe', 'sidelocks', 'backhair']
					.map(i => (i === s.id && was !== undefined ? was || 'none' : q[i].s))
					.join();
			const all = (S.hairAuto ||= {});
			const auto = { ...all[now(old)] };
			const fit = (id, list) => {
				if (!list?.length || (q[id].s !== 'none' && list.includes(q[id].s))) return;
				if (q[id].s === 'none' ? !(id in auto) || auto[id] === 'none' : auto[id] === q[id].s)
					auto[id] = q[id].s = list[0];
			};
			delete auto[s.id];
			if (k === 'none') auto[s.id] = 'mine';
			else if (s.id === 'backhair') {
				fit('fringe', GOES.back[k]?.front);
				fit('sidelocks', GOES.back[k]?.sides);
			} else if (s.id === 'fringe') {
				fit('backhair', GOES.front[k]?.back);
				fit('sidelocks', GOES.front[k]?.sides);
			}
			all[now()] = auto;
		}
		if (/^(hscreen|heyes|hmouth)$/.test(s.id) && k !== 'none' && q.wholehead.s === 'none') {
			q.wholehead.s = 'face';
			if (s.id !== 'hscreen' && q.hscreen.s === 'none') q.hscreen.s = 'plate';
			if (q.headform.s !== 'none') {
				const w = q.headform.s;
				q.headform.s = 'none';
				wholeHead('headform', 'none', q, w);
				q.coat.s = 'none';
			}
		}
		wholeHead(s.id, k, q, old);
		if (
			s.id === 'headform' &&
			k !== 'none' &&
			(q.coat.s === 'none' || S.coatAuto === JSON.stringify([q.coat.s, q.coat.c]))
		) {
			const F = {
				wolf: ['wolf', '#c4c7d2', '#ffffff', '#5b6070'],
				bear: ['snout', '#6a4a36', '#b98a62', '#3a2a20'],
				cat: ['pale', '#e8973a', '#fff2e0', '#8a4a20'],
				bigcat: ['tiger', '#f29a3a', '#fff4e6', '#2a2024'],
				fox: ['fox', '#e8762a', '#fff2e0', '#2f2430'],
				dog: ['pale', '#b9824a', '#fff2e0', '#5a3420'],
				panda: ['panda', '#f4f4f8', '#ffffff', '#23252f'],
				bull: ['snout', '#4a3630', '#d9b48f', '#2a2024'],
				goat: ['pale', '#eceef4', '#ffffff', '#9aa0b0'],
				rabbit: ['pale', '#d9b48f', '#fff8ec', '#8a6a4a'],
				duck: ['bird', '#3f8f5a', '#eceef4', '#23252f'],
				crow: ['plain', '#2f3040', '#4a4c60', '#1a1c26'],
				eagle: ['bird', '#5a4030', '#ffffff', '#2a2024'],
				lizard: ['scales', '#5aa85a', '#e8f0b8', '#2a5a34'],
				dragon: ['scales', '#a3324a', '#ffd98a', '#4a1424'],
				shark: ['pale', '#5480b0', '#eef2fa', '#2a4668'],
				critter: ['shiba', '#e8973a', '#fff2e0', '#8a4a20'],
				mix: ['pale', '#b9824a', '#fff2e0', '#5a3420'],
			}[k];
			if (F) {
				q.coat.s = F[0];
				q.coat.c = [F[1], F[2], F[3], F[2]];
				S.coatAuto = JSON.stringify([q.coat.s, q.coat.c]);
			}
		}
		if (s.id === 'headform' && k === 'none') q.coat.s = 'none';
		if (k !== 'none' && KITSLOTS.some(z => z.id === s.id)) {
			const mark = /^furmark/.test(s.id);
			if (!/^(critter|mix)$/.test(q.headform.s) && !(mark && q.coat.s !== 'none')) {
				q.wholehead.s = 'none';
				q.headform.s = q.kind === 'petit' ? 'critter' : 'mix';
				const g = of('headform').sug?.(q.headform.s, q);
				if (g) q.headform.c = [...g];
			}
			if (mark && q.coat.s === 'none') {
				q.coat.s = 'plain';
				const g = of('coat').sug?.('plain', q);
				if (g) q.coat.c = [...g];
			}
			if (s.id === 'muzzle') q.beak.s = 'none';
			if (s.id === 'beak') q.muzzle.s = 'none';
		}
		if (k === 'none') return;
		const long = c =>
			/^(long|pigtails|side)$/.test(c.hair.s) ||
			/^(straight|wavy|verylong|mane|bigcurls|cornrowslong|locs|boxbraids|hime|jelly|low|split)$/.test(
				c.backhair.s,
			) ||
			['hx1', 'hx2', 'hx3'].some(h => /pony|twin|tail|drill|braid/.test(c[h].s));
		const was = clone(q);
		was[s.id].s = old || 'none';
		if (/^(headform|coat|ears|tail)$/.test(s.id)) furColours(s.id, k, q);
		if (LAYERS.includes(s.id)) {
			const full = q.hair.s;
			const bare = LAYERS.every(i => i === s.id || q[i].s === 'none') && (!old || old === 'none');
			q.hair.s = 'none';
			if (full !== 'none' || (bare && q.headform.s === 'none' && q.wholehead.s === 'none')) {
				const [f, sd, b, x] = MATCH[full] || ['choppy', 'chin', 'bob'];
				for (const [i, v] of [
					['fringe', f],
					['sidelocks', sd],
					['backhair', b],
				])
					if (i !== s.id && q[i].s === 'none' && of(i).styles[v]) q[i].s = v;
				if (x && ['hx1', 'hx2', 'hx3'].every(i => q[i].s === 'none')) q.hx1.s = x;
			}
		} else if (s.id === 'hair')
			for (const i of LAYERS) {
				q[i].s = 'none';
				delete q[i].R;
			}
		if (s.tab === 'hair' && !S.tips && long(was) && !long(q)) q.hair.o.tips = 0;
	},
	// Opens the drawing board
	async draw(slot) {
		const cover = (
			{
				top: [
					'outer',
					'cape',
					'harness',
					'braces',
					'armour',
					'shoulders',
					'back',
					'backpiece',
					'clipped',
					'apron',
				],
				outer: ['cape', 'armour', 'shoulders', 'back', 'backpiece', 'clipped', 'harness'],
				legs: ['apron', 'waistlay', 'overskirt', 'overskirt2', 'belt', 'legstrap', 'legwear', 'outer'],
			}[slot] || []
		).filter(i => S.cfg[i] && S.cfg[i].s !== 'none' && !S.hidden.has(i));
		S.off = [...(S.off || []), ...cover];
		S.past = false;
		S.hidden.delete(slot);
		if (cover.length) {
			for (const i of cover) S.hidden.add(i);
			show();
			while (need || busyBuild) await new Promise(r => setTimeout(r, 30));
		}
		design.open(slot);
	},
	shot: (p, tab) => SH?.shot(p, tab),
	touched(id, k) {
		if (id === 'hair' && k === 'tips') S.tips = true;
	},
	tools: () => tools(),
	calm: v => {
		view.calm = !!v;
		if (!life || S.move !== 'Idle') return;
		life.auto = !v;
		v ? life.play('idle-a', { fade: 0.35, loop: true }) : life.go('idle', { fade: 0.3 });
	},
	sides: (l, r) => {
		Object.assign(view.box, { l, r });
		place(true);
	},
	lift: d => {
		if (d === (view.lift || 0)) return;
		view.box.b += d - (view.lift || 0);
		view.lift = d;
		place(true);
	},
	lean: d => {
		view.py = Math.min(0.6, Math.max(-0.6, view.py + d));
	},
	settled: async () => {
		while (need || busyBuild) await new Promise(r => setTimeout(r, 30));
	},
	free: () => !!hero && !SC.now && !roam && !design.on && !S.past,
	place: { page: T => PL.page(T), dock: () => PL.dock() },
	strips: { page: T => PL.b.b.a.page(T), dock: () => PL.b.b.a.dock() },
	shapes: { pic: i => PL.b.a.pic(i), page: T => PL.b.a.page(T), dock: () => PL.b.a.dock() },
	panels: { page: T => PL.a.page(T), dock: () => PL.a.dock(), zone: () => PL?.a.zone() || 'full' },
	seat: () => seat,
	unveil(id) {
		if (S.hidden.delete(id)) show();
		tools();
	},
	cam: () => cam,
	preview,
	begin: c => begin(c),
	surprise: kind => surprise(kind),
	locks: () => SC.locks(),
	shapeFace: g => SC.shapeFace(g),
	shape: id => SC.shape(id),

	setKind(k) {
		if (S.cfg.kind === k) return;
		const t = twin(S.cfg, k, S.twin);
		edit(c => {
			for (const i of Object.keys(c)) if (!(i in t.cfg)) delete c[i];
			Object.assign(c, clone(t.cfg));
		});
		S.twin = t.memo;
		view.zone = 'full';
		view.gz = 1;
		PN.draw(true);
		tools();
	},
	// Pictures the sheet does not have yet
	live(key, change, zone, rear, slot, sketch, crop) {
		const cv = el('canvas', { width: SIZE, height: SIZE, class: 'pic wait' });
		const first = sketch || (slot && iconPic(shapeOf(S.tab)));
		if (first) cv.getContext('2d').drawImage(first, 0, 0, SIZE, SIZE);
		const r = slot && recipe(slot, { crop, rear, style: key.split('.')[1] });
		const o = r
			? { change, zone: r.zone, item: r.item, crop: r.crop, yaw: r.yaw, still: 1 }
			: {
					change,
					zone,
					yaw: rear
						? 3.6
						: ({ face: 0.16, heads: 0.16, eyes: 0.1, mouths: 0.1, noses: 0.6, earside: 0.95 }[zone] ?? 0.4),
				};
		requestAnimationFrame(() =>
			portrait(
				cv,
				r ? r.c : S.cfg,
				r
					? 'item ' + key
					: [key, S.cfg.body, S.cfg.kind, S.cfg.skin.c[0], S.cfg.eyes.c, S.cfg.eyes.c2, S.cfg.blank].join(),
				{ ...o, w: SIZE, h: SIZE },
			),
		);
		return cv;
	},
	// a pose on the plain figure, for as long as the sheet has no picture of it
	posePic(k) {
		const cv = el('canvas', { width: SIZE, height: SIZE, class: 'pic wait' });
		const c = { ...clone(BLANK), body: S.cfg.body, kind: S.cfg.kind };
		requestAnimationFrame(() =>
			portrait(cv, c, ['pose', k, c.body, c.kind].join(), {
				change: () => {},
				zone: 'full',
				yaw: 0.3,
				pose: k,
				w: SIZE,
				h: SIZE,
			}),
		);
		return cv;
	},
	// one hand from close by, on the plain figure
	handPic(k) {
		const cv = el('canvas', { width: SIZE, height: SIZE, class: 'pic wait' });
		const c = { ...clone(BLANK), body: S.cfg.body, hands: { L: k } };
		requestAnimationFrame(() =>
			portrait(cv, c, ['hand', k, c.body].join(), {
				change: () => {},
				zone: 'full',
				yaw: 0.15,
				hand: k,
				w: SIZE,
				h: SIZE,
			}),
		);
		return cv;
	},
	// back to a person: everything animal comes off, hair returns if there was none
	human(c) {
		for (const id of [
			'headform',
			'coat',
			'ears',
			'tail',
			'horns',
			'wings',
			'extras',
			'pawhands',
			'pawfeet',
			...KITSLOTS.map(s => s.id),
		])
			if (c[id]) c[id].s = 'none';
		const mine = c.species && c === S.cfg && S.person?.r === S.run ? S.person : null;
		const q = mine || ready_('hoyo')[0].cfg;
		if (c.species) {
			for (const i of PERSON) c[i] = clone(q[i]);
			c.shape = mine ? clone(mine.shape) : {};
		}
		c.species = '';
		if (c.hair.s === 'none' && LAYERS.every(i => c[i].s === 'none') && c.wholehead.s === 'none')
			for (const i of ['hair', ...LAYERS, ...(mine ? ['hx1', 'hx2', 'hx3'] : [])]) c[i] = clone(q[i]);
	},
	// lays a ready-made animal over the character, keeping its name, figure and personality
	animal(c, k) {
		const was = c.species;
		const p = petit.species[k];
		if (!was && c === S.cfg) {
			S.person = { r: S.run };
			for (const i of [...PERSON, 'shape', 'hair', ...LAYERS, 'hx1', 'hx2', 'hx3']) S.person[i] = clone(c[i]);
		}
		if (!c.species)
			for (const h of ['hair', 'fringe', 'sidelocks', 'backhair', 'hx1', 'hx2', 'hx3']) c[h].s = 'none';
		c.species = k;
		c.wholehead.s = 'none';
		if (c.top.s === 'none' && c.outer.s === 'none') c.top.s = 'tee';
		if (c.legs.s === 'none' && !/dress|pinafore/.test(c.top.s)) c.legs.s = 'shorts';
		for (const id in p.slots || {}) {
			const [s, col, o] = p.slots[id];
			delete c[id].R;
			c[id].s = s;
			if (col) c[id].c = c[id].c.map((q, i) => col[i] ?? col[col.length - 1]);
			Object.assign(c[id].o, o || {});
		}
		for (const q in p.more || {})
			c[q] =
				p.more[q] && typeof p.more[q] === 'object' && !Array.isArray(p.more[q])
					? { ...c[q], ...clone(p.more[q]) }
					: clone(p.more[q]);
		layFace(
			c,
			k,
			KITSLOTS.map(s => s.id),
		);
		layBuild(c, k, was);
	},
	done(slot, list, print) {
		for (const i of S.off || []) S.hidden.delete(i);
		S.off = [];
		if (list) {
			lay(S.cfg, slot, list, print);
			commit();
		} else draft();
		size();
		slot === 'face' && hero?.remark ? hero.remark(bodyLook(S.cfg)) : show();
		PN.draw(true);
	},
};
// Picking an animal head takes the hair and hair clips off and adds the ears that belong to it
const EARS = {
	wolf: 'wolf',
	bear: 'bear',
	cat: 'cat',
	bigcat: 'bear',
	fox: 'fox',
	dog: 'folded',
	panda: 'bear',
	bull: 'goat',
	goat: 'goat',
	rabbit: 'bunny',
	critter: 'cat',
	mix: 'cat',
};
const ONHEAD = ['hair', 'fringe', 'sidelocks', 'backhair', 'hx1', 'hx2', 'hx3', 'clips'];
function wholeHead(id, k, q, old) {
	if (id !== 'headform') return;
	const was = EARS[old];
	if (k !== 'none') {
		if (!old || old === 'none') {
			S.hairWas = Object.fromEntries([...ONHEAD, 'ears'].filter(i => q[i]).map(i => [i, clone(q[i])]));
			for (const i of ONHEAD) if (q[i]) q[i].s = 'none';
		}
		if ((q.ears.s === 'none' && (!old || old === 'none')) || (was && q.ears.s === was))
			q.ears.s = EARS[k] || 'none';
		else if (!EARS[k] && /^(cat|wolf|fox|bear|folded|goat|bunny)$/.test(q.ears.s)) q.ears.s = 'none';
	} else if (old && old !== 'none') {
		const w = S.hairWas;
		S.hairWas = null;
		if (w) {
			const own = ONHEAD.slice(0, 7).some(i => q[i].s !== 'none');
			for (const i in w)
				if (i === 'ears' ? q.ears.s === was : !own || (i === 'clips' && q.clips.s === 'none'))
					q[i] = clone(w[i]);
		} else {
			if (q.ears.s === was) q.ears.s = 'none';
			if (ONHEAD.slice(0, 4).every(i => q[i].s === 'none')) {
				const d = ready_('hoyo')[0].cfg;
				for (const i of ONHEAD.slice(0, 4)) q[i] = clone(d[i]);
			}
		}
	}
}

const OWNCOL = /^(elf|fin|feather|robot|dragon|devil|shark|scorpion|snake|bird|beaver|rat)$/;
function furColours(id, k, q) {
	if (q.coat.s === 'none') return;
	const [f, p, m] = q.coat.c;
	const auto = (S.furAuto ||= {});
	const set = (i, c) => {
		const n = q[i].c.map((v, j) => c[j] ?? v);
		q[i].c = n;
		auto[i] = JSON.stringify(n);
	};
	for (const i of ['ears', 'tail']) {
		const st = q[i].s;
		if (st === 'none' || OWNCOL.test(st)) continue;
		if (i !== id && auto[i] !== JSON.stringify(q[i].c) && !(i === 'ears' && id === 'headform')) continue;
		if (i === 'ears') set(i, q.coat.s === 'panda' ? [m, m, p, m] : [f, '#ffb3c4', p, f]);
		else set(i, [f, p, m]);
	}
}
const PERSON = ['skin', 'brows', 'brow', 'lash', 'lashes', 'eyes'];
const LAYERS = ['fringe', 'sidelocks', 'backhair'];

const MATCH = {
	pigtails: ['choppy', 'chin', 'up', 'twinhigh'],
	bob: ['blunt', 'chin', 'bob'],
	long: ['choppy', 'long', 'straight'],
	messy: ['choppy', 'short', 'layered'],
	buns: ['blunt', 'chin', 'bob', 'buns'],
	pixie: ['wispy', 'short', 'tapered'],
	side: ['sidepart', 'chin', 'up', 'sidetail'],
	crop: ['choppy', 'short', 'tapered'],
	buzz: ['back', 'tucked', 'tapered'],
};
var PN = panel(kit);
Object.assign(kit, { used: PN.used, PALETTE: PN.PALETTE });
const design = (kit.studio = studio(kit));
var SC = screens(kit, PN);
var PL = both(paneling(kit, PN), both(shaping(kit, PN), both(striping(kit, PN), placing(kit, PN))));

// blank slate and surprise
$('new').onclick = () => SC.start();
$('seek').onclick = () => SC.find();
const turn = d => {
	view.gy += (d * Math.PI) / 4;
};
$('tl').onclick = () => turn(-1);
$('tr').onclick = () => turn(1);
$('kind').onclick = () => kit.setKind(S.cfg.kind === 'petit' ? 'hoyo' : 'petit');
$('veil').onclick = () => {
	const s = PN.cur?.slot;
	if (!s) return;
	if (S.hidden.has(s.id)) S.hidden.delete(s.id);
	else {
		S.hidden.add(s.id);
		toast('Hidden for now, not removed.');
	}
	S.past = false;
	show();
	PN.strip();
	tools();
};
$('past').onclick = () => {
	S.past = !S.past;
	show();
	tools();
	if (S.past) toast('This is how it looked when you opened it.');
};
const HAIRS = [
	'#15161d',
	'#2a3b55',
	'#5a2a1e',
	'#8a5a3a',
	'#e6c98a',
	'#e6eefb',
	'#d92b3a',
	'#ff9cc4',
	'#7fd6d0',
	'#7a5cff',
	'#2f8a4a',
];
const lum = h =>
	parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11;
function dress(c, r, any) {
	const DARK = ['#15161d', '#23252f', '#2f3340', '#3a3f52', '#4a3a30', '#26303a'];
	const LIGHT = ['#eceef4', '#f4ead2', '#d5d8e2', '#ffffff'];
	const MID = ['#5b6070', '#9aa0b0', '#c9b48a', '#6a5a4a'];
	const BRIGHT = [
		'#d92b3a',
		'#ff5a3c',
		'#ff8a2e',
		'#ffc83a',
		'#2f8a4a',
		'#1f9a96',
		'#3a8fff',
		'#2a4bd0',
		'#5a3fd8',
		'#9a6bff',
		'#d0508a',
		'#ff8fc0',
		'#7a1020',
		'#2f5a44',
		'#2f6f86',
	];
	const dk = any(DARK);
	const lt = any(LIGHT);
	const md = any(MID);
	const mn = any(BRIGHT);
	const ac = any(BRIGHT.filter(q => q !== mn));
	const mt = any(['#d4d8e4', '#ffd98a']);
	const over = c.outer.s !== 'none';
	const set = (id, a, b, l = dk, x = ac) => {
		const q = c[id];
		if (q) q.c = q.c.map((_, i) => [a, b, l, a, x, mt][i] ?? mt);
	};
	const flip = r() < 0.3;
	set('outer', flip ? dk : mn, flip ? mn : dk, flip ? mn : lt);
	set('top', over ? (flip ? mn : any([lt, dk])) : any([mn, mn, lt, dk]), over ? dk : any([dk, lt]), dk);
	set('legs', r() < 0.75 ? dk : any([md, lt]), r() < 0.3 ? mn : dk);
	if (r() < 0.6) set('shoes', any([dk, lt, md]), any([lt, dk, ac]), dk);
	set('socks', any([lt, dk, ac]), ac);
	set('gloves', any([dk, dk, md]), ac);
	set('hat', any([mn, dk, ac]), any([dk, lt]));
	set('cape', any([mn, dk]), any([dk, mn]));
	set('neck', any([ac, mn, dk]), dk, mt);
	for (const id of [
		'belt',
		'harness',
		'waistlay',
		'legstrap',
		'legwear',
		'braces',
		'armour',
		'shoulders',
		'bracers',
		'handwear',
	])
		if (c[id])
			c[id].c = c[id].c.map((q, i) =>
				i ? ([ac, dk, ac, mt][i - 1] ?? mt) : lum(c.legs.c[0]) < 90 && /legstrap/.test(id) ? md : dk,
			);
	const PAT = ['top', 'outer', 'legs'];
	const one = r() < 0.3 ? any(PAT) : '';
	for (const s of SLOTS) {
		const o = c[s.id]?.o;
		if (!o) continue;
		for (const q of s.opts)
			if (
				/^(pat|g|mat|trimk|stud|stitchc|detail|wear|sl|sr|gs)$/.test(q.k) &&
				!(q.k === 'pat' && s.id === one) &&
				!(q.k === 'g' && !one && s.id === 'top' && r() < 0.4) &&
				!(q.k === 'trimk' && r() < 0.15) &&
				!(q.k === 'mat' && r() < 0.2)
			)
				o[q.k] = q.d;
		if (q_(s.opts, 'fade') && r() < 0.85) o.fade = 0;
		if (q_(s.opts, 'split')) o.split = 0;
	}
	const extra = SLOTS.filter(
		s =>
			!s.must &&
			!s.odd &&
			!/^(outer|fringe|sidelocks|backhair|hx\d|wholehead|socks)$/.test(s.id) &&
			c[s.id].s !== 'none',
	).sort(() => r() - 0.5);
	for (const s of extra.slice(1 + Math.floor(r() * 4))) c[s.id].s = 'none';
}
const q_ = (l, k) => l.some(o => o.k === k);
// Combinations that still have known faults stay out of Random until they are repaired
const spare = c => {
	const none = id => {
		if (c[id]) c[id].s = 'none';
	};
	const long = /coat|trench|robe|lab|officer|kimono|yukata/.test(c.outer.s);
	const dress = /dress|pinafore|tunic/.test(c.top.s);
	const skirt = /pleats|ruffle|long|slit|mermaid|hakama|harem/.test(c.legs.s);
	if (/hood/.test(c.cape.s)) none('cape');
	if (long && (dress || skirt)) c.outer.s = 'denim';
	if (c.outer.s !== 'none') {
		none('sleeves');
		if (c.top.s === 'widedress') c.top.s = 'dress';
	}
	if (/tied|tails|drape/.test(c.waistlay?.s)) none('waistlay');
	if (c.cape.s !== 'none') for (const id of ['back', 'backpiece', 'wings', 'tail']) none(id);
	if (c.tail.s !== 'none') {
		none('back');
		none('backpiece');
	}
	if (c.harness.s === 'cape') none('harness');
	if (c.socks.s === 'warmers') none('socks');
	if (
		(c.ears.s !== 'none' || c.horns.s !== 'none') &&
		/straw|bucket|hardhat|cone|tophat|helmet/.test(c.hat.s)
	)
		none('hat');
	return c;
};
// One or two small items for Random, in the colours of the rest. A pair counts as one
const scatter = (r, P) => {
	const small = [
		'badge',
		'pin',
		'star',
		'heart',
		'flower',
		'leaf',
		'paw',
		'patch',
		'ribbon',
		'bow',
		'gem',
		'stud',
	];
	const out = [];
	const where = Object.keys(SPOTS).sort(() => r() - 0.5);
	for (const w of where.slice(0, r() < 0.6 ? 1 : 2)) {
		const k = small.splice(Math.floor(r() * small.length), 1)[0];
		const I = ITEMS[k];
		const q = P[Math.floor(r() * P.length)];
		out.push({
			k,
			...SPOTS[w],
			r: Math.round(r() * 24 - 12),
			s: +(1.3 + r() * 0.7).toFixed(2),
			l: 0,
			c: I.c.map((v, i) => (i ? v : q)),
			...(/^(shoe|arm)$/.test(w) && r() < 0.5 ? { m: 1 } : {}),
		});
	}
	return out;
};
export function surprise(kind = S.cfg.kind) {
	const r = Math.random;
	const any = a => a[Math.floor(r() * a.length)];
	const c = clone(DEFAULT);
	const P = any(SETS)[1];
	const odd = r() < 0.4;
	c.light = 'game';
	c.hair.o.build = 'chunk';
	c.eyes.style = 'gem';
	c.name = any([
		'Pip',
		'Moss',
		'Vex',
		'Juniper',
		'Cobalt',
		'Tango',
		'Wisp',
		'Rook',
		'Clover',
		'Dynamo',
		'Hazel',
		'Zigzag',
		'Bramble',
		'Sprocket',
		'Nova',
		'Tumble',
	]);
	c.persona = any(Object.keys(PERSONA));
	c.scene = Math.floor(r() * SCENES.length);
	c.body = any(BODIES)[0];
	c.shape = r() < 0.5 ? { ...any(FRAMES)[1] } : {};
	for (const [k] of SHAPE.slice(1))
		if (r() < 0.3 && k !== 'belly') c.shape[k] = +(r() * 0.8 - 0.4).toFixed(2);
	for (const [k] of FACE.slice(0, 12)) if (r() < 0.5) c.face[k] = +(r() * 0.9 - 0.35).toFixed(2);
	c.skin.c = [any(odd ? SKINS : SKINS.slice(0, 8))];
	const ec = any(PALETTE.slice(10, 31));
	c.eyes.c = [ec, any(['#ffd27a', '#fff0b0', '#c8f4ff', '#ffc8ee'])];
	c.eyes.pupil = r() < 0.6 ? 'round' : any(X.pupils)[0];
	if (r() < 0.15) c.eyes.c2 = [any(PALETTE.slice(10, 31)), '#e8ffb0'];
	const h = any(HAIRS);
	const h2 = r() < 0.5 ? h : any([...HAIRS, ...P]);
	c.hair.c = [h, h2, any(P)];
	c.hair.s =
		c.body === 'basem' && r() < 0.8
			? any(['crop', 'crop', 'pixie', 'messy', 'buzz'])
			: any(Object.keys(of('hair').styles).slice(1));
	c.hair.o.tips = r() < 0.5 ? 0.8 : 0;
	c.hair.o.streak = r() < 0.3 ? 1 : 0;
	c.brow = h;
	for (const s of SLOTS) {
		if (s.id === 'hair') continue;
		const t = c[s.id];
		const ks = Object.keys(s.styles).slice(1);
		const chance = s.must ? 1 : s.odd ? (odd ? (s.rare ?? 0.4) : 0) : (s.rare ?? 0.35);
		t.s = r() < chance ? any(ks) : 'none';
		t.c = t.c.map((_, i) => P[(i + (s.shift || 0)) % P.length]);
		if (s.sug && t.s !== 'none' && r() < 0.8) t.c = [...(s.sug(t.s, c) || t.c)];
		for (const o of s.opts) {
			if (s.pair && o.k === 'side') continue;
			/* pairs stay pairs */ if (o.t === 'pick') t.o[o.k] = any(o.l)[0];
			else if (o.t === 'txt')
				t.o[o.k] = any([
					'PUNK',
					'NOPE',
					'LOUD',
					'404',
					'07',
					'HEX',
					'RIOT',
					'ZZZ',
					'OK',
					'88',
					'WILD',
					'MOTH',
				]);
			else if (o.t === 'rng' && r() < 0.5)
				t.o[o.k] = +Math.max(o.lo, Math.min(1, o.d + r() * 0.8 - 0.4)).toFixed(2);
		}
	}
	dress(c, r, any);
	spare(c);
	X.settle?.(c, r);
	c.kind = kind;
	if (kind === 'petit') {
		for (const i of [
			'ears',
			'tail',
			'horns',
			'wings',
			'extras',
			'coat',
			'headform',
			'pawhands',
			'pawfeet',
			'mecharm',
			'mechleg',
			'mask',
		])
			if (c[i]) c[i].s = 'none';
		c.species = '';
		c.shape = {};
		c.face = {};
		if (r() < 0.6) kit.animal(c, any(Object.keys(petit.species)));
		vary(c);
	} else if (r() < 0.6) {
		c.hair.s = 'none';
		for (const i of LAYERS) c[i].s = any(Object.keys(of(i).styles).slice(1));
		if (c.headform.s !== 'none') for (const i of [...LAYERS, 'hx1', 'hx2', 'hx3']) c[i].s = 'none';
	} else for (const i of [...LAYERS, 'hx1', 'hx2', 'hx3']) c[i].s = 'none';
	if (r() < 0.22) c.placed = scatter(r, P);
	if (!c.species && c.headform.s === 'none') {
		anyFace(c, r);
		if (r() < 0.125 && c.coat.s === 'none') dabble(c, r);
	}
	return spare(c);
}
// Random for everything, for the open tab only, or for the colours only
const PLAIN = {
	body: ['shape', 'skin', 'body', 'bodymarks', 'skinlook'],
	face: ['face', 'eyes', 'brow', 'feat', 'marks', 'fangs', 'makeup'],
	vibe: ['persona', 'scene'],
};
function mix(scope) {
	const q = surprise();
	const name = S.cfg.name;
	if (S.past) S.past = false;
	if (scope !== 'colour') S.hairAuto = null;
	if (scope === 'all') {
		S.hidden.clear();
		S.twin = null;
		S.cfg = clean({ ...q, name: S.id ? name : q.name });
	} else if (scope === 'tab') {
		for (const p of pagesOf(S.tab)) for (const i of p.slots) S.cfg[i] = q[i];
		for (const k of PLAIN[S.tab] || []) S.cfg[k] = q[k];
		if (S.tab === 'body' && S.cfg.kind === 'petit') {
			if (q.species) kit.animal(S.cfg, q.species);
			else if (S.cfg.species) kit.human(S.cfg);
		}
		if (S.tab === 'hair' && LAYERS.every(i => S.cfg[i].s === 'none') && S.cfg.hair.s === 'none')
			S.cfg.hair.s = 'messy';
		S.cfg = clean(S.cfg);
	} else {
		const s = SETS[Math.floor(Math.random() * SETS.length)][1];
		const a = Math.floor(Math.random() * 4);
		PN.dressIn([...s.slice(a), ...s.slice(0, a)], S.cfg, {
			clothes: 1,
			hair: S.cfg.kind !== 'petit',
			eyes: 1,
		});
	}
	look(S.cfg);
	show();
	commit();
	$('name').value = S.cfg.name;
	if (SC.now === 'find') SC.find();
	else PN.draw(true);
}
$('random').onclick = () => {
	const p = $('pop');
	p.hidden = !p.hidden;
	if (p.hidden) return;
	const t = TABS.find(q => q[0] === S.tab)[1].toLowerCase();
	p.replaceChildren(
		...[
			['all', 'Everything'],
			['tab', 'Only ' + t],
			['colour', 'Only colours'],
		].map(([k, n]) => {
			const b = el('button', { onclick: () => mix(k) });
			b.innerHTML = icon('random');
			b.append(n);
			return b;
		}),
	);
};
addEventListener(
	'pointerdown',
	e => {
		if (!$('pop').hidden && !e.target.closest('#pop, #random')) $('pop').hidden = true;
	},
	true,
);

// crew, sharing, export
const ask = (t, p, yes) =>
	new Promise(ok => {
		$('askt').textContent = t;
		$('askp').textContent = p;
		$('askyes').textContent = yes;
		const d = $('ask');
		const end = v => {
			d.close();
			ok(v);
		};
		$('askyes').onclick = () => end(true);
		$('askno').onclick = () => end(false);
		d.oncancel = () => ok(false);
		d.showModal();
	});
const safe = async () =>
	!S.edited ||
	(await ask(
		'Leave ' + S.cfg.name + '?',
		S.cfg.name + ' has changes that are not in your crew yet. They will be lost.',
		'Leave without saving',
	));
const pics = new Map();
const pq = [];
let pbusy = false;
export function shoot(h, c, w, H0, o = {}) {
	// draws one character into a canvas with the page's own renderer
	const s = new THREE.Scene();
	const sun = lights(s);
	s.add(h.group);
	h.group.scale.setScalar(tallness(c));
	const { cam: cm } = aimAt(h, o, w, H0);
	if (o.hand) {
		const p = new V3().setFromMatrixPosition(h.av.bones[H('L_Hand')].matrixWorld);
		const k = o.hand === 'hip' ? 0.3 : 0.17;
		if (o.hand === 'hip') p.x -= 0.07;
		else p.y -= 0.05;
		cm.near = 0.05;
		cm.updateProjectionMatrix();
		cm.position.set(p.x + k * 0.5, p.y + k * 0.35, p.z + k / Math.tan((12 * Math.PI) / 180));
		cm.lookAt(p);
	}
	const sc = SCENES[c.scene] || SCENES[0];
	const pic = shot(s, cm, w, H0, {
		clear: o.clear || o.plain,
		back: o.plain ? ['#5a6178', '#3a3f52', '#5a6178'] : sc[1],
	});
	const cv = el('canvas', { width: w, height: H0 });
	const g2 = cv.getContext('2d');
	sun.dispose();
	if (o.plain) backdrop(g2, 0, 0, w, H0);
	g2.drawImage(pic, 0, 0);
	return cv;
}
async function picture(c, w, H0, o) {
	const h = await make(c);
	const L = new Life(h, c.persona);
	grip(L, c);
	await ready(R, st, scene, cam, h.group);
	if (o?.still) await pose(L);
	else {
		await (o?.pose
			? strike(L, o.pose, { fade: 0 })
			: o?.photo && L.photo
				? L.photo()
				: o?.clip
					? L.play(o.clip, { fade: 0 })
					: L.go('idle', { fade: 0 }));
		for (let i = 0; i < 40; i++) {
			L.update(1 / 30, null);
			await breathe();
		}
	}
	const cv = shoot(h, c, w, H0, o);
	drop(h);
	return cv;
}
function portrait(cv, c, key, o = {}) {
	const put = p => {
		const g = cv.getContext('2d');
		g.drawImage(p, 0, 0, cv.width, cv.height);
		cv.classList.remove('wait');
	};
	if (pics.has(key)) return put(pics.get(key));
	const job = async () => {
		if (!cv.isConnected || pics.has(key)) return cv.isConnected && put(pics.get(key));
		let q = c;
		if (o.change) {
			q = clone(c);
			o.change(q);
		}
		const p = await picture(
			q,
			o.w || 300,
			o.h || 360,
			o.change
				? {
						zone: o.zone,
						yaw: o.yaw,
						item: o.item,
						crop: o.crop,
						still: o.still,
						pose: o.pose,
						hand: o.hand,
						plain: 1,
					}
				: undefined,
		);
		for (const [k, q] of pics) {
			if (pics.size < 160) break;
			pics.delete(k);
			q.width = q.height = 0;
		}
		pics.set(key, p);
		put(p);
	};
	job.cv = cv;
	pq.push(job);
	if (!pbusy) {
		pbusy = true;
		(async () => {
			while (pq.length) {
				while (busyBuild) await new Promise(r => setTimeout(r, 40));
				const seen = pq.findIndex(j => {
					if (!j.cv.isConnected) return true;
					const r = j.cv.getBoundingClientRect();
					return r.width && r.bottom > 0 && r.top < innerHeight;
				});
				try {
					await pq.splice(Math.max(0, seen), 1)[0]();
				} catch (e) {
					console.error('portrait', e);
				}
				await new Promise(r => setTimeout(r, 16));
			}
			pbusy = false;
		})();
	}
}
$('crew').addEventListener('close', () => {
	swapped = null;
	$('stage').append($('toast'));
});
let swapped = null; // the last saved character that was replaced, so it can come back
function card(q, del, swap) {
	const cv = el('canvas', { width: 300, height: 360 });
	const b = el(
		'div',
		{ class: 'card' },
		el(
			'button',
			{
				onclick: async () => {
					if (!(await safe())) return;
					try {
						put(q.cfg || (await decode(q.code)), del && q.mine ? q.id : null, q.name + ' is ready to edit');
						$('crew').close();
					} catch (e) {
						toast(e.message);
					}
				},
			},
			cv,
			el('span', { textContent: q.name }),
		),
	);
	if (del) {
		const x = el('button', {
			class: 'x',
			'aria-label': 'Delete ' + q.name,
			onclick: async () => {
				if (
					await ask(
						'Delete ' + q.name + '?',
						'This cannot be undone. Copy the code first if you might want them back.',
						'Delete',
					)
				)
					del(q);
			},
		});
		x.innerHTML = ICON.bin;
		b.append(x);
	}
	if (swap) {
		b.append(
			el('button', {
				class: 'rep',
				textContent: q.id === S.id ? 'Save here' : 'Replace',
				'aria-label': 'Replace ' + q.name + ' with ' + S.cfg.name,
				onclick: () => swap(q, false),
			}),
		);
		if (swapped?.id === q.id)
			b.append(
				el('button', {
					class: 'rep hot',
					textContent: 'Undo',
					'aria-label': 'Bring back ' + swapped.name,
					onclick: () => swap(q, true),
				}),
			);
	}
	(async () => {
		try {
			const c = q.cfg || (await decode(q.code));
			requestAnimationFrame(() => portrait(cv, c, q.code || 'cast' + q.name));
		} catch {}
	})();
	return b;
}
function crew() {
	if (!$('crew').open) return;
	$('nowname').textContent = S.cfg.name;
	const known = S.id && store.mine.some(q => q.id === S.id);
	$('savenote').textContent = !known ? 'Not saved yet' : S.edited ? 'Changes not saved' : 'Saved';
	$('savenew').hidden = !known;
	$('save').textContent = known ? 'Save changes' : 'Save';
	portrait($('nowpic'), S.cfg, JSON.stringify(S.cfg));
	$('mine').replaceChildren(
		...(store.mine.length
			? store.mine.map(q =>
					card(
						{ ...q, mine: 1 },
						async d => {
							await store.remove(d.id);
							if (S.id === d.id) {
								named(null);
								draft();
							}
							crew();
						},
						async (d, back) => {
							if (back) {
								const o = swapped;
								swapped = null;
								await store.save(o.id, o.name, o.code);
								if (S.id === o.id) named(o.was);
								S.edited = true;
								draft();
								crew();
								return toast(o.name + ' is back');
							}
							if (
								d.id !== S.id &&
								!(await ask(
									'Replace ' + d.name + '?',
									S.cfg.name +
										' takes the place of ' +
										d.name +
										' in your crew. You can undo this while your crew is open.',
									'Replace',
								))
							)
								return;
							if (d.id !== S.id) swapped = { id: d.id, name: d.name, code: d.code, was: S.id };
							await save(false, d.id);
						},
					),
				)
			: [el('p', { textContent: 'Nobody here yet. Save this character to start your crew.' })]),
	);
}
// One save at a time, and always of the character that was there when the button was pressed
let saving = null;
const save = (asNew, id = asNew ? null : S.id) =>
	saving ||
	(saving = keep(id).finally(() => {
		saving = null;
	}));
const keep = async id => {
	const was = S.id;
	const run = S.run;
	const snap = clone(S.cfg);
	const code = await encode(snap);
	const r = await store.save(id, snap.name, code);
	if (!r.ok) {
		$('codeout').hidden = false;
		$('codeout').value = code;
		toast('This browser would not save. Copy the code instead.');
		return;
	}
	if (S.id === was && S.run === run) {
		named(r.id);
		opened(snap);
		S.edited = JSON.stringify(S.cfg) !== JSON.stringify(snap);
		commit(true);
	}
	crew();
	toast(snap.name + ' saved to your crew');
};
function give(name, blob) {
	const a = el('a', { href: URL.createObjectURL(blob), download: name });
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 120000);
	toast('Saved ' + name);
}
const slug = () =>
	S.cfg.name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '') || 'character';
const png = c =>
	new Promise(r =>
		c.toBlob(b => {
			c.width = c.height = 0;
			r(b);
		}, 'image/png'),
	);
const busy = async (b, fn) => {
	b.disabled = true;
	try {
		await fn();
	} catch (e) {
		console.error(e);
		toast('That did not work. Try again.');
	}
	b.disabled = false;
};
$('menu').onclick = () => {
	$('crew').showModal();
	$('codeout').hidden = true;
	crew();
};
$('crewx').onclick = () => $('crew').close();
$('crew').addEventListener('click', e => {
	if (e.target === $('crew')) $('crew').close();
});
$('save').onclick = () => busy($('save'), () => save(false));
$('savenew').onclick = () => busy($('savenew'), () => save(true));
// Safari only lets a page copy in the moment of the tap, so it gets a promise of the code
$('copy').onclick = () =>
	busy($('copy'), async () => {
		const job = encode(S.cfg);
		const out = $('codeout');
		let ok = false;
		try {
			const C = navigator.clipboard;
			if (window.ClipboardItem && C.write)
				await C.write([
					new ClipboardItem({ 'text/plain': job.then(t => new Blob([t], { type: 'text/plain' })) }),
				]);
			else await C.writeText(await job);
			ok = true;
		} catch {}
		const code = await job;
		out.hidden = false;
		out.value = code;
		if (!ok) {
			out.focus();
			out.select();
			out.setSelectionRange(0, code.length);
			try {
				ok = document.execCommand('copy');
			} catch {}
		}
		if (ok) toast('Code copied. Send it to a friend.');
		else $('exnote').textContent = 'Copying was blocked. The code is selected above, so copy it by hand.';
	});
$('load').onclick = async () => {
	try {
		const c = await decode($('codein').value);
		if (!(await safe())) return;
		put(c, null, c.name + ' loaded');
		$('codein').value = '';
		$('crew').close();
	} catch (e) {
		$('exnote').textContent = e.message;
		$('codein').focus();
	}
};
$('codein').onkeydown = e => {
	if (e.key === 'Enter') $('load').click();
};
$('getpic').onclick = () =>
	busy($('getpic'), async () =>
		give(slug() + '.png', await png(await picture(S.cfg, 1200, 1500, { zone: 'full', photo: 1 }))),
	);
$('getglb').onclick = () =>
	busy($('getglb'), async () => {
		const b = $('getglb');
		const t = b.textContent;
		b.textContent = 'Building model';
		await new Promise(r => setTimeout(r, 30));
		try {
			const { bundle } = await import('./export.js');
			await give(
				slug() + '.zip',
				await bundle(
					S.cfg,
					R,
					await encode(S.cfg),
					await png(await picture(S.cfg, 1200, 1500, { zone: 'full', clear: true })),
				),
			);
		} finally {
			b.textContent = t;
		}
	});
store.onchange = crew;

// input
$('undo').onclick = () => step(-1);
$('redo').onclick = () => step(1);
$('name').oninput = e => {
	S.cfg.name = e.target.value;
	if (SC.now === 'start') S.named = e.target.value.trim();
};
$('name').onchange = () => {
	S.cfg.name = $('name').value.trim() || 'Unnamed';
	$('name').value = S.cfg.name;
	if (SC.now !== 'start') commit();
};
$('name').onkeydown = e => {
	if (e.key === 'Enter') e.target.blur();
};
const cvs = $('view');
const ptr = new Map();
let pinch = 0;
let down = null;
const zoom = k => {
	if (roam) roam.zoom(k);
	else view.gz = Math.min(1.7, Math.max(0.35, view.gz * k));
};
cvs.addEventListener('contextmenu', e => {
	if (PL.sel >= 0) e.preventDefault();
});
cvs.addEventListener('pointerdown', e => {
	cvs.setPointerCapture(e.pointerId);
	if (PL.down(e)) {
		ptr.clear();
		down = null;
		document.activeElement?.blur?.();
		return;
	}
	ptr.set(e.pointerId, [e.clientX, e.clientY]);
	pinch = 0;
	down = [e.clientX, e.clientY, e.timeStamp, ptr.size];
	document.activeElement?.blur?.();
});
cvs.addEventListener('pointermove', e => {
	if (PL.move(e)) return;
	const p = ptr.get(e.pointerId);
	if (!p) return;
	const dx = e.clientX - p[0];
	const dy = e.clientY - p[1];
	ptr.set(e.pointerId, [e.clientX, e.clientY]);
	if (ptr.size === 2) {
		const [a, b] = [...ptr.values()];
		const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
		if (pinch) zoom(pinch / d);
		pinch = d;
		if (!roam && room)
			view.py = Math.min(0.6, Math.max(-0.6, view.py + ((dy / 2 / view.box.h) * view.d * 0.5) / room.hh));
		return;
	}
	if (roam) {
		roam.turn(dx, dy);
		return;
	}
	view.gy += dx * 0.011;
	view.yaw += dx * 0.006;
	view.gp = Math.min(0.7, Math.max(-0.25, view.gp + dy * 0.005));
});
for (const k of ['pointerup', 'pointercancel'])
	cvs.addEventListener(k, e => {
		if (PL.up(e)) return;
		const one = ptr.size === 1;
		ptr.delete(e.pointerId);
		pinch = 0;
		if (
			k === 'pointerup' &&
			one &&
			down &&
			down[3] === 1 &&
			!roam &&
			Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8 &&
			e.timeStamp - down[2] < 350
		)
			tapped(e.clientX, e.clientY);
	});
// A tap opens the options of whatever it landed on. On the Vibe tab it only gets a reaction
function tapped(x, y) {
	if (SC.now === 'locks') return SC.tap(x, y);
	if (kit.under?.on) kit.under.leave();
	if (!hero || PL.tap(x, y)) return;
	const r = cvs.getBoundingClientRect();
	const at = (dx, dy) =>
		touch(hero, cam, ((x + dx - r.left) / r.width) * 2 - 1, 1 - ((y + dy - r.top) / r.height) * 2);
	const q = at(0, 0) || at(-12, 0) || at(12, 0) || at(0, -12) || at(0, 12);
	const top = hero.av.J[H('C_Head')][1];
	life?.poke?.(
		q &&
			(q.key === 'hair' ||
				q.key === 'mane' ||
				/^head/.test(q.key) ||
				(q.key === 'body' && q.rest[1] > top - 0.02))
			? 'head'
			: undefined,
	);
	if (!q || SC.now || S.tab === 'vibe' || S.past || PN.cur?.tap?.(q)) return;
	const C = S.cfg;
	const [, ry, rz] = q.rest;
	const hy = hero.av.J[H('C_Head')];
	const pick = l => l.find(i => C[i].s !== 'none');
	let to = null;
	if (q.key === 'body') {
		const n = q.name;
		to = /Iris|EyeWhite|Highlight/.test(n)
			? ['face', 'eyes']
			: /Eyelash|Eyeline|EyeExtra/.test(n)
				? ['face', 'lashes']
				: /Brow/.test(n)
					? ['face', 'brows']
					: /Mouth/.test(n)
						? ['face', 'mouth']
						: /Face/.test(n)
							? ['face', 'faceshape']
							: C.socks.s !== 'none' && ry < hy[1] * 0.3
								? 'socks'
								: C.coat.s !== 'none'
									? 'coat'
									: ['body', 'shape'];
	} else if (q.key === 'mane') {
		const side = Math.abs(q.rest[0]) > 0.055 && rz > hy[2] - 0.03;
		to = pick(
			rz > hy[2] + 0.05 && !side
				? ['fringe', 'sidelocks', 'backhair', 'hx1']
				: side
					? ['sidelocks', 'fringe', 'backhair', 'hx1']
					: ['backhair', 'hx1', 'sidelocks', 'fringe'],
		);
		if (!to) return;
	} else if (/^head(form|fur)$/.test(q.key)) to = 'headform';
	else if (/^limb/.test(q.key))
		to = pick(ry < hy[1] * 0.35 ? ['pawfeet', 'pawhands'] : ['pawhands', 'pawfeet']);
	else if (C[q.key]?.s) to = q.key;
	if (!to) return;
	if (Array.isArray(to)) {
		if (S.tab !== to[0] || PN.cur?.id !== to[1]) PN.open(...to);
	} else if (PN.cur?.slot?.id !== to) PN.openSlot(to);
}
cvs.addEventListener(
	'wheel',
	e => {
		e.preventDefault();
		if (!PL.wheel(e)) zoom(Math.exp(e.deltaY * 0.001));
	},
	{ passive: false },
);
const KEY = {
	KeyW: 'up',
	ArrowUp: 'up',
	KeyS: 'down',
	ArrowDown: 'down',
	KeyA: 'left',
	ArrowLeft: 'left',
	KeyD: 'right',
	ArrowRight: 'right',
};
const typing = () =>
	/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range';
addEventListener('keydown', e => {
	if (roam) {
		if (KEY[e.code]) {
			roam.keys[KEY[e.code]] = 1;
			e.preventDefault();
		} else if (e.code === 'Space') {
			roam.jump();
			e.preventDefault();
		} else if (e.code === 'KeyF') roam.kick();
		else if (e.code === 'KeyE') roam.emote();
		else if (e.code === 'Escape') $('leave').click();
		return;
	}
	if (e.code === 'Escape' && !$('pop').hidden) {
		$('pop').hidden = true;
		return;
	}
	if (typing() || $('crew').open || design.on) return;
	if (PL.key(e)) {
		e.preventDefault();
		return;
	}
	if (e.key === '/') {
		e.preventDefault();
		SC.find();
		return;
	}
	if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
		e.preventDefault();
		step(e.shiftKey ? 1 : -1);
	}
	if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
		e.preventDefault();
		step(1);
	}
});
addEventListener('keyup', e => {
	if (roam && KEY[e.code]) roam.keys[KEY[e.code]] = 0;
});
addEventListener('blur', () => {
	if (roam) roam.keys = {};
});
const sk = $('stick');
const knob = sk.firstElementChild;
let sid = null;
const mv = e => {
	const r = sk.getBoundingClientRect();
	let x = ((e.clientX - r.left) / r.width) * 2 - 1;
	let y = ((e.clientY - r.top) / r.height) * 2 - 1;
	const m = Math.hypot(x, y);
	if (m > 1) {
		x /= m;
		y /= m;
	}
	if (roam) roam.stick = { x, y };
	knob.style.translate = `${x * 42}px ${y * 42}px`;
};
sk.addEventListener('pointerdown', e => {
	sid = e.pointerId;
	sk.setPointerCapture(sid);
	mv(e);
});
sk.addEventListener('pointermove', e => {
	if (e.pointerId === sid) mv(e);
});
for (const k of ['pointerup', 'pointercancel'])
	sk.addEventListener(k, () => {
		sid = null;
		if (roam) roam.stick = { x: 0, y: 0 };
		knob.style.translate = '';
	});
$('hop').onpointerdown = () => roam?.jump();
$('hit').onpointerdown = () => roam?.kick();
$('emote').onclick = () => roam?.emote();

// Phones throw pages away in the background without a word
const park = () => {
	if (S.at < 0 || SC.now === 'start') return;
	const o = design.debug?.undo.length ? design.debug : null;
	const c = o ? clone(S.cfg) : S.cfg;
	if (o && !o.own) lay(c, o.slot, o.list, o.under > 0);
	/* a placed item holds its drawing already */ if (step1(c) !== S.hist[S.at]) draft(c, true);
};
addEventListener('pagehide', park);
document.addEventListener('visibilitychange', () => {
	if (document.hidden) park();
});
// Phones also take the graphics memory away
{
	let t;
	cvs.addEventListener('webglcontextlost', () => {
		clearTimeout(t);
		t = setTimeout(() => {
			root.classList.remove('ready');
			fail('The 3D view stopped. Your character is kept. Reload to go on.');
		}, 4000);
	});
	cvs.addEventListener('webglcontextrestored', () => {
		clearTimeout(t);
		root.classList.add('ready');
		$('again').hidden = true;
	});
}

// start
const bar = v => {
	$('bootbar').value = v;
};
let fresh = false;
const fail = m => {
	$('bootmsg').textContent = m;
	$('bootbar').hidden = true;
	$('again').hidden = false;
};
$('again').onclick = () => location.reload();
async function start(d) {
	const s = d?.cfg ? d : store.draft();
	fresh = !s?.cfg;
	if (s?.cfg) {
		try {
			S.cfg = clean(s.cfg);
			S.id = s.id || null;
			S.edited = !!s.edited;
			S.first = s.first ? clean(s.first) : clone(S.cfg);
		} catch {}
	} else {
		S.cfg = clean(ready_('hoyo')[0].cfg);
		S.first = clone(S.cfg);
	}
	opened(S.first || clone(S.cfg));
	let sick = null;
	const files = [source(S.cfg.body), import('../z/hero.js')];
	for (const f of files) f.catch(() => {}); // all at once: each step used to wait for the one before
	try {
		boot3d();
	} catch {
		fail('This browser cannot show 3D graphics. Try another browser.');
		return;
	}
	look(S.cfg);
	$('name').value = S.cfg.name;
	PN.tabsFor();
	if (fresh) SC.start(true);
	else PN.draw();
	view.yaw = -1;
	busyBuild = true;
	try {
		bar(0.08);
		await files[0];
		bar(0.35);
		$('bootmsg').textContent = 'Getting dressed';
		const stand = async () => {
			const c = clone(S.cfg);
			const h = await make(c);
			h.made = c;
			bar(0.6);
			h.cam = cam;
			h.group.scale.setScalar(tallness(c));
			bar(0.9);
			await ready(R, st, scene, cam, h.group);
			await swap(h, c);
		};
		try {
			await stand();
		} catch (e) {
			if (/fetch|load|network|import/i.test(e?.message)) throw e;
			console.error(e);
			failed(e, S.cfg);
			sick = step1();
			const q = JSON.stringify(S.first) !== JSON.stringify(S.cfg) ? S.first : null;
			try {
				if (!q) throw 0;
				S.cfg = clone(q);
				await stand();
			} catch {
				S.cfg = clean(ready_('hoyo')[0].cfg);
				S.id = null;
				S.run = ++runs;
				opened(clone(S.cfg));
				await stand();
			}
		}
	} catch (e) {
		console.error(e);
		fail('The page is being updated. Try again in a moment.');
		return;
	}
	busyBuild = false;
	loadClips(BASE.url).catch(() => {});
	if (need) build();
	const e = S.edited;
	if (sick) {
		S.hist = [sick, step1()];
		S.at = 1;
		look(S.cfg);
		$('name').value = S.cfg.name;
		PN.draw(true);
		tools();
		toast(
			'Your last character could not be drawn. Undo brings it back, and nothing in your crew has changed.',
			9000,
		);
	} else commit(true);
	S.edited = e;
	life.auto = true;
	R.setAnimationLoop(t => {
		try {
			frame(t);
		} catch (e) {
			if (!broke.has(e.message)) {
				broke.add(e.message);
				console.error(e);
			}
		}
	});
	requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('ready')));
}
const begun = d =>
	start(d).catch(e => {
		console.error(e);
		fail('Something went wrong. Reload to try again.');
	});
begun();
window.__oc = {
	PL,
	failed: () => read('oc-failed', []),
	design,
	S,
	view,
	PN,
	SC,
	mix,
	get seat() {
		return seat;
	},
	get room() {
		return room;
	},
	cam: () => cam,
	put,
	move,
	surprise,
	picture,
	get hero() {
		return hero;
	},
	get life() {
		return life;
	},
	get roam() {
		return roam;
	},
	get R() {
		return R;
	},
	st: () => st,
	busy: () => busyBuild,
};
