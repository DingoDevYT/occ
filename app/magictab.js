// The Magic tab of the colour sheet: living tiles, three colours straight below them, ready-made sets, and size, speed and strength behind Fine-tune
import {
	MAGIC,
	KNOBS,
	BODIES,
	PATTERNS,
	MOVES,
	EDGES,
	OWNC,
	tileMaterial,
	cleanRecipe,
	fxShape,
	fxUniforms,
} from '../z/magic.js';
import { read, write } from './panel.js';
import { STAGE } from '../z/shade.js';
import * as THREE from 'three';
const calm = () => {
	try {
		return matchMedia('(prefers-reduced-motion: reduce)').matches;
	} catch {
		return false;
	}
};

const S = 96;
const COLS = 6;
let T;
let scene;
let cam;
let quad;
let cells = [];
let loop = 0;
let last = 0;
let busy = false;
const mats = {};
const ready = new Set();
const idOf = (k, r) => fxShape([k, 0, 0, r]);
function material(kind, r) {
	const k = idOf(kind, r);
	if (mats[k]) return mats[k];
	const m = (mats[k] = tileMaterial(kind, r));
	const R = STAGE.now?.R;
	if (R) {
		const s = new THREE.Scene();
		const q = new THREE.Mesh(quad.geometry, m);
		q.frustumCulled = false;
		s.add(q);
		(R.compileAsync ? R.compileAsync(s, cam) : Promise.resolve(R.compile(s, cam))).then(
			() => {
				ready.add(k);
				wake();
			},
			() => ready.add(k),
		);
	}
	return m;
}
async function draw(now) {
	const R = STAGE.now?.R;
	const L = cells.filter(c => c.cv.isConnected && ready.has(c.id));
	if (!R || !L.length || busy) return;
	const rows = Math.ceil(L.length / COLS);
	const h = rows * S;
	if (!T || T.height < h) {
		T?.dispose();
		T = new THREE.WebGLRenderTarget(COLS * S, h, { depthBuffer: false });
	}
	const was = {
		t: R.getRenderTarget(),
		a: R.autoClear,
		c: R.getClearColor(new THREE.Color()),
		al: R.getClearAlpha(),
	};
	R.autoClear = false;
	R.setClearColor(0, 0);
	T.viewport.set(0, 0, T.width, T.height);
	T.scissorTest = false;
	R.setRenderTarget(T);
	R.clear(true, false, false);
	L.forEach((c, i) => {
		const m = mats[c.id];
		const u = m.uniforms;
		if (c.r) {
			const n = fxUniforms([{ k: 'my', r: c.r, on: [0], c: c.c }]);
			for (const q of ['uMX', 'uMY', 'uMD']) u[q].value = n[q].value;
		}
		c.c.forEach((x, n) => u.uMC.value[n].set(x));
		u.uMP.value[0].set(1.8 ** (c.p?.size || 0), 1, 1 + (c.p?.power || 0), 0);
		u.uTime.value = 20 + (calm() ? 0 : (now / 1000) * (1 + (c.p?.speed || 0)) ** 2);
		quad.material = m;
		T.viewport.set((i % COLS) * S, Math.floor(i / COLS) * S, S, S);
		R.setRenderTarget(T);
		R.render(scene, cam);
	});
	R.setRenderTarget(was.t);
	R.autoClear = was.a;
	R.setClearColor(was.c, was.al);
	busy = true;
	const px = new Uint8Array(T.width * h * 4);
	try {
		if (R.readRenderTargetPixelsAsync) await R.readRenderTargetPixelsAsync(T, 0, 0, T.width, h, px);
		else R.readRenderTargetPixels(T, 0, 0, T.width, h, px);
	} catch {
		busy = false;
		return;
	}
	busy = false;
	L.forEach((c, i) => {
		const g = c.cv.getContext('2d');
		const d = g.createImageData(S, S);
		const x0 = (i % COLS) * S;
		const y0 = Math.floor(i / COLS) * S;
		for (let y = 0; y < S; y++) {
			const a = ((y0 + S - 1 - y) * T.width + x0) * 4;
			d.data.set(px.subarray(a, a + S * 4), y * S * 4);
		}
		g.putImageData(d, 0, 0);
		c.cv.classList.remove('wait');
	});
}
function step(t) {
	loop = 0;
	cells = cells.filter(c => c.cv.isConnected || c.age++ < 30);
	if (!cells.length) return;
	if (!document.hidden && t - last > 82) {
		last = t;
		draw(t);
	}
	if (!calm() || cells.some(c => c.cv.classList.contains('wait'))) loop = requestAnimationFrame(step);
}
const wake = () => {
	if (!loop) loop = requestAnimationFrame(step);
};
// A tile that keeps moving for as long as it is on the page
export function magicPic(k, c = MAGIC[k]?.c || OWNC, p, r) {
	if (!scene) {
		scene = new THREE.Scene();
		cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
		cam.position.z = 1;
		quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
		quad.frustumCulled = false;
		scene.add(quad);
	}
	const cv = document.createElement('canvas');
	cv.width = cv.height = S;
	cv.className = 'pic wait';
	cells.push({ cv, k, c, p, r, id: idOf(k, r), age: 0 });
	material(k, r);
	wake();
	return cv;
}
export const magicStyle = v =>
	`background:linear-gradient(135deg,${v[1][0]} 8%,${v[1][1]} 48%,${v[1][2]} 92%)`;

const LIKELY = ['fire', 'nebula', 'metal', 'water', 'flow', 'lava', 'pearl'];
const ahead = new Set();
let turn = 0;
async function getReady(U, key, box) {
	const me = ++turn;
	const nap = ms => new Promise(r => setTimeout(r, ms));
	const R = STAGE.now?.R;
	const few = (navigator.deviceMemory || 8) < 4 ? 2 : 3;
	const L = [...LIKELY, ...Object.keys(MAGIC).filter(k => !LIKELY.includes(k))].slice(0, few);
	const all = () => R.info.programs.every(p => p.isReady());
	await nap(250);
	for (const k of L) {
		for (let i = 0; i < 400 && (!all() || document.hidden); i++) {
			await nap(50);
			if (me !== turn) return;
		}
		if (me !== turn || !box.isConnected) return;
		const h = U.hero();
		if (!h?.prepare) return;
		const id = (h.uid = h.uid || Math.random());
		const was = key + k + id;
		if (ahead.has(was)) continue;
		ahead.add(was);
		try {
			await U.prepare(h, State(U), key, [k, MAGIC[k].c]);
		} catch (e) {
			console.warn('ahead', k, e);
			return;
		}
		await nap(60);
	}
}
const State = U => U.S.cfg;

let making = 0;
let section = 'start';
let at = 0;
const mine = () =>
	read('oc-materials', [])
		.map(q => {
			const r = cleanRecipe(q?.[3]);
			return r && Array.isArray(q[1]) && q[1].length === 3 && q[1].every(c => /^#[0-9a-f]{6}$/i.test(c))
				? ['my', q[1], q[2] || {}, r]
				: null;
		})
		.filter(Boolean)
		.slice(0, 24);
const startFrom = v =>
	v && MAGIC[v[0]]
		? ['my', [...v[1]], { ...v[2] }, { b: v[0], p: [], m: 'still', e: 'none' }]
		: ['my', [...OWNC], {}, { b: 'cloth', p: [['clouds', 2, 0, 0]], m: 'up', e: 'rim' }];
// Surprise me: pairs that were looked at and work, with colours that go together
const PAIRS = [
	['glass', 'stars', 'ribbons', 'along'],
	['glass', 'bolts', '', 'still'],
	['metal', 'scales', '', 'still'],
	['cloth', 'cracks', 'sparkle', 'still'],
	['liquid', 'drops', 'stars', 'down'],
	['glow', 'cracks', '', 'still'],
	['cloth', 'scales', 'sparkle', 'still'],
	['glass', 'ribbons', 'sparkle', 'along'],
	['metal', 'cracks', '', 'still'],
	['cloth', 'flames', 'sparkle', 'up'],
	['fire', 'sparkle', '', 'up'],
	['nebula', 'bolts', '', 'still'],
	['water', 'scales', '', 'still'],
	['pearl', 'sparkle', '', 'still'],
	['flow', 'stars', '', 'along'],
];
const TONES = [
	['#1a1430', '#8a5af0', '#ffd9f2'],
	['#0a1c34', '#2f8ae0', '#e6fbff'],
	['#3a0c18', '#e04a3a', '#ffe0a0'],
	['#0c2e2a', '#2cb48a', '#f0ffd8'],
	['#2a1030', '#e0509c', '#fff0c8'],
	['#2a2e3a', '#8a94aa', '#5af0ff'],
	['#2e1a08', '#d8902a', '#fff4c8'],
	['#101430', '#5a6af0', '#a0fff0'],
];
export const surprise = (r = Math.random) => {
	const any = l => l[Math.floor(r() * l.length)];
	const [b, p1, p2, m] = any(PAIRS);
	return [
		'my',
		[...any(TONES)],
		{},
		{
			b,
			p: [[p1, 2, 0, 0], ...(p2 ? [[p2, r() < 0.5 ? 1 : 2, -0.2, 0]] : [])],
			m,
			e: any(['none', 'rim', 'tint', 'rim']),
		},
	];
};
function maker(U, key, redraw, put, now) {
	const { el, tile, tiles, chips, range, fine, note, h3, page, one, tint, commit, toast } = U;
	const v = now();
	const r = v[3];
	const c = v[1];
	const ready_ = !!MAGIC[r.b];
	const change = f => {
		const q = JSON.parse(JSON.stringify(now()));
		f(q);
		put(q);
		redraw();
	};
	const pic = (r2, c2 = c) => magicPic('my', c2, {}, { b: 'cloth', p: [], m: 'still', e: 'none', ...r2 });
	const SEC = [
		['start', 'Start'],
		...(ready_ ? [] : [['body', 'Body']]),
		['pattern', 'Pattern'],
		['move', 'Movement'],
		['edge', 'Edge'],
		['colour', 'Colours'],
	];
	if (!SEC.some(q => q[0] === section)) section = 'pattern';
	const box = [];
	if (section === 'start')
		box.push(
			note('Start from any material. It keeps its look; you change what you like.'),
			tiles(
				tile(
					'empty',
					'Empty',
					!ready_,
					() =>
						change(q => {
							if (ready_) {
								q[1] = [...OWNC];
								q[2] = {};
								q[3] = startFrom()[3];
							}
						}),
					pic({ p: [['clouds', 2, 0, 0]] }),
				),
				...Object.keys(MAGIC).map(k =>
					tile(
						k,
						MAGIC[k].n,
						r.b === k,
						() =>
							change(q => {
								if (q[3].b === k) return;
								q[1] = [...MAGIC[k].c];
								q[2] = {};
								q[3] = { b: k, p: [], m: 'still', e: 'none' };
							}),
						magicPic(k, r.b === k ? c : undefined),
					),
				),
			),
		);
	if (section === 'body')
		box.push(
			tiles(
				...Object.entries(BODIES).map(([k, t]) =>
					tile(
						k,
						t,
						r.b === k,
						() =>
							change(q => {
								q[3].b = k;
							}),
						pic({ b: k }),
					),
				),
			),
		);
	if (section === 'pattern') {
		const max = ready_ ? 1 : 2;
		const on = r.p.map(p => p[0]);
		at = Math.min(at, Math.max(0, r.p.length - 1));
		box.push(
			note(
				max > 1
					? 'Up to two, one on top of the other. Tap again to take one off.'
					: 'One more on top. Tap again to take it off.',
			),
			tiles(
				tile(
					'none',
					'None',
					!on.length,
					() =>
						change(q => {
							q[3].p = [];
						}),
					U.none(),
				),
				...Object.entries(PATTERNS).map(([k, t]) =>
					tile(
						k,
						t,
						on.includes(k),
						() =>
							change(q => {
								const i = q[3].p.findIndex(p => p[0] === k);
								if (i >= 0) {
									q[3].p.splice(i, 1);
									at = 0;
								} else {
									if (q[3].p.length >= max) q[3].p.shift();
									q[3].p.push([k, 2, 0, 0]);
									at = q[3].p.length - 1;
								}
							}),
						pic({ b: ready_ ? 'cloth' : r.b, p: [[k, 2, 0, 0]] }),
					),
				),
			),
		);
		if (r.p.length) {
			const P = () => now()?.[3]?.p[at];
			const put1 = (i, x) => {
				const p = P();
				if (p) p[i] = x;
			};
			box.push(
				...(r.p.length > 1
					? [
							chips(
								r.p.map((p, i) => [i, PATTERNS[p[0]]]),
								i => at === i,
								i => {
									at = i;
									redraw();
								},
							),
						]
					: [h3(PATTERNS[r.p[0][0]])]),
				note('Its colour'),
				el(
					'div',
					{ class: 'pal' },
					c.map((h, i) =>
						el('button', {
							class: 'sw',
							style: 'background:' + h,
							'aria-label': ['Deep', 'Main', 'Light'][i],
							'aria-pressed': r.p[at][1] === i,
							onclick: () =>
								change(q => {
									q[3].p[at][1] = i;
								}),
						}),
					),
				),
				el('div', { class: 'sls' }, [
					range(
						'Pattern size',
						() => P()?.[2] || 0,
						x => put1(2, x),
						0,
						-1,
						tint,
					),
					range(
						'Pattern strength',
						() => P()?.[3] || 0,
						x => put1(3, x),
						0,
						-1,
						tint,
					),
				]),
			);
		}
	}
	if (section === 'move')
		box.push(
			chips(
				Object.entries(MOVES),
				k => now()?.[3]?.m === k,
				k =>
					change(q => {
						q[3].m = k;
					}),
			),
			el('div', { class: 'sls' }, [
				range(
					'Speed',
					() => now()?.[2]?.speed || 0,
					x => {
						const q = now();
						if (q) (q[2] ||= {}).speed = x;
					},
					0,
					-1,
					tint,
				),
			]),
		);
	if (section === 'edge')
		box.push(
			tiles(
				...Object.entries(EDGES).map(([k, t]) =>
					tile(
						k,
						t,
						r.e === k,
						() =>
							change(q => {
								q[3].e = k;
							}),
						pic({ b: ready_ ? 'cloth' : r.b, e: k }),
					),
				),
			),
		);
	if (section === 'colour') {
		open = Math.min(open, 2);
		const names = ready_ ? MAGIC[r.b].cn : ['Deep', 'Main', 'Light'];
		const bar = el(
			'div',
			{ class: 'dots', role: 'group', 'aria-label': 'Colours', style: 'justify-content:flex-start;gap:14px' },
			names.map((t, i) =>
				el(
					'button',
					{
						class: 'dot',
						'aria-label': t,
						'aria-pressed': i === open,
						onclick: () => {
							open = i;
							redraw();
						},
					},
					el('i', { style: 'background:' + c[i] }),
					el('span', { textContent: t }),
				),
			),
		);
		box.push(
			bar,
			one(
				() => now()?.[1][open] || '#ffffff',
				h => {
					if (now()) now()[1][open] = h;
				},
				U.PALETTE,
				tint,
				() => {
					const k = now()?.[1];
					if (k) {
						bar.children[open].firstChild.style.background = k[open];
						U.dot();
					}
				},
			),
		);
	}
	const name = el('input', {
		type: 'text',
		maxLength: 16,
		placeholder: 'Name',
		value: r.n || '',
		'aria-label': 'Name of this material',
		style:
			'min-width:0;flex:1;font:inherit;padding:0 12px;min-height:42px;border-radius:8px;border:2px solid var(--line,#444);background:var(--p1);color:var(--ink)',
		onchange: () => {
			const q = now();
			if (!q) return;
			const n = cleanRecipe({ ...q[3], n: name.value })?.n;
			if (n) q[3].n = n;
			else delete q[3].n;
			commit();
		},
	});
	const L = mine();
	const here = L.findIndex(q => (q[3].n || '') === (r.n || '') && r.n);
	const keep = el('button', {
		textContent: here >= 0 ? 'Update' : 'Keep',
		onclick: () => {
			const q = JSON.parse(JSON.stringify(now()));
			if (!q[3].n) q[3].n = 'Mine ' + (L.length + 1);
			put(q);
			const i = L.findIndex(x => x[3].n === q[3].n);
			if (i >= 0) L[i] = q;
			else L.unshift(q);
			write('oc-materials', L.slice(0, 24));
			toast(q[3].n + ' is in your materials.');
			redraw();
		},
	});
	const del =
		here >= 0 &&
		el('button', {
			textContent: 'Delete',
			onclick: () => {
				L.splice(here, 1);
				write('oc-materials', L);
				toast('Deleted from your materials. This character keeps it.');
				redraw();
			},
		});
	return page(
		el(
			'div',
			{ style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' },
			h3('Make one'),
			el('button', {
				textContent: 'All materials',
				onclick: () => {
					making = 0;
					redraw(false);
				},
			}),
		),
		el(
			'div',
			{ style: 'display:flex;gap:6px;align-items:stretch' },
			[
				el('button', {
					textContent: 'Surprise me',
					onclick: () => {
						const s2 = surprise();
						if (now()?.[3]?.n) s2[3].n = '';
						put(s2);
						section = 'colour';
						redraw();
					},
				}),
				name,
				keep,
				del,
			].filter(Boolean),
		),
		chips(
			SEC,
			k => section === k,
			k => {
				section = k;
				redraw();
			},
		),
		...box,
	);
}
// the page
let open = 1;
// U: the panel's own building blocks, so this page looks and behaves like the others
export function magicSheet(U, key, redraw) {
	const {
		el,
		S: State,
		edit,
		tint,
		commit,
		tile,
		tiles,
		note,
		h3,
		page,
		range,
		fine,
		one,
		none,
		used,
		light,
		dot,
	} = U;
	const now = () => State.cfg.fx?.[key];
	const v = now();
	if (making && v?.[0] !== 'my') making = 0;
	const put = q => {
		edit(c => {
			if (q) (c.fx ||= {})[key] = q;
			else if (c.fx) {
				delete c.fx[key];
				if (!Object.keys(c.fx).length) delete c.fx;
			}
		}, 'tint');
		dot();
	};
	if (making) return maker(U, key, redraw, put, now);
	const pick = tiles(
		tile(
			'none',
			'None',
			!v,
			() => {
				put(null);
				redraw();
			},
			none(),
		),
		...Object.keys(MAGIC).map(k =>
			tile(
				k,
				MAGIC[k].n,
				v?.[0] === k,
				() => {
					if (now()?.[0] !== k) put([k, [...MAGIC[k].c]]);
					redraw();
				},
				magicPic(k, now()?.[0] === k ? now()[1] : undefined),
			),
		),
		...mine().map((q, i) =>
			tile(
				'my' + i,
				q[3].n || 'Mine ' + (i + 1),
				v?.[0] === 'my' && JSON.stringify(v) === JSON.stringify(q),
				() => {
					put(JSON.parse(JSON.stringify(q)));
					redraw();
				},
				magicPic('my', q[1], q[2], q[3]),
			),
		),
		tile(
			'make',
			'Make one',
			making || v?.[0] === 'my',
			() => {
				making = 1;
				if (now()?.[0] !== 'my') put(startFrom(now()));
				redraw(false);
			},
			magicPic(
				'my',
				['#241a5a', '#ff5ab0', '#fff2b0'],
				{},
				{
					b: 'glass',
					p: [
						['ribbons', 1, -0.3, 0],
						['sparkle', 2, 0, 0.4],
					],
					m: 'along',
					e: 'rim',
				},
			),
		),
	);
	pick.classList.add('magic');
	getReady(U, key, pick);
	{
		const on = v && [...pick.children].find(b => b._k === v[0]);
		const there = () => U.hero()?.meshes?.some(m => m.userData.fxk?.includes(v[0]));
		const t = on?.querySelector('span');
		if (on && !there()) {
			const was = t.textContent;
			const t0 = performance.now();
			const look = () => {
				if (there() || performance.now() - t0 > 20000 || (!on.isConnected && performance.now() - t0 > 500)) {
					t.textContent = was;
					on.removeAttribute('aria-busy');
				} else setTimeout(look, 120);
			};
			t.textContent = 'Getting ready';
			on.setAttribute('aria-busy', 'true');
			setTimeout(look, 120);
		}
	}
	/* the first time on a piece takes a few seconds */ if (!v)
		return page(
			pick,
			note('Tap one to put it on this colour. Every colour of every piece can have its own.'),
		);
	if (v[0] === 'my')
		return page(
			pick,
			el('button', {
				class: 'hot',
				textContent: 'Change ' + (v[3].n || 'it'),
				onclick: () => {
					making = 1;
					redraw(false);
				},
			}),
		);
	making = 0;
	const M = MAGIC[v[0]];
	open = Math.min(open, M.cn.length - 1);
	const set = (i, h) => {
		now()[1][i] = h;
	};
	const bar = el(
		'div',
		{
			class: 'dots',
			role: 'group',
			'aria-label': 'Colours of ' + M.n,
			style: 'justify-content:flex-start;gap:14px',
		},
		M.cn.map((t, i) => {
			const b = el(
				'button',
				{
					class: 'dot',
					'aria-label': t,
					'aria-pressed': i === open,
					onclick: () => {
						open = i;
						redraw(true);
					},
				},
				el('i', { style: 'background:' + v[1][i] }),
				el('span', { textContent: t }),
			);
			return b;
		}),
	);
	const outfit = () => {
		const L = used()
			.filter(c => c !== State.cfg.skin.c[0])
			.sort((a, b) => light(a) - light(b));
		const sat = c => {
			const q = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
			return Math.max(...q) - Math.min(...q);
		};
		if (!L.length) return M.c;
		const mid = [...L].sort((a, b) => sat(b) - sat(a))[0];
		const hi = L[L.length - 1];
		return [
			L[0] === mid ? U.mix(mid, '#0a0a14', 0.65) : L[0],
			mid,
			hi === mid ? U.mix(mid, '#ffffff', 0.7) : hi,
		];
	};
	const same = (a, b) => a.join() === b.join();
	const ready_ = [...Object.entries(M.sets).map(([n, c]) => [n, c]), ['My outfit', outfit()]];
	const sets = el(
		'div',
		{ class: 'tiles six' },
		ready_.map(([n, c]) =>
			tile(
				n,
				n[0].toUpperCase() + n.slice(1),
				same(c, v[1]),
				() => {
					put([v[0], [...c], ...(v[2] ? [v[2]] : [])]);
					redraw();
				},
				magicPic(v[0], c),
			),
		),
	);
	const picker = one(
		() => now()?.[1][open] || '#ffffff',
		h => {
			if (now()) set(open, h);
		},
		U.PALETTE,
		tint,
		() => {
			const c = now()?.[1];
			if (!c) return;
			bar.children[open].firstChild.style.background = c[open];
			dot();
			for (const q of cells) if (q.k === v[0] && q.live) q.c = c;
		},
	);
	const knobs = Object.entries(KNOBS).map(([k, t]) =>
		range(
			t,
			() => now()?.[2]?.[k] || 0,
			x => {
				const q = now();
				if (!q) return;
				const p = { ...q[2], [k]: x };
				for (const i in p) if (Math.abs(p[i]) < 0.011) delete p[i];
				if (Object.keys(p).length) q[2] = p;
				else q.length = 2;
			},
			0,
			-1,
			tint,
		),
	);
	{
		const q = cells.filter(q => q.k === v[0])[0];
		if (q) q.live = 1;
	}
	return page(pick, h3('Colours'), bar, sets, picker, fine(knobs));
}
