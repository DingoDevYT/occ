// Two pages: Makeup on the Face tab and Skin marks on the Body tab
import {
	MAKEUP,
	MARKSHAPES,
	START,
	BEASTLY,
	newMakeup,
	newMark,
	drawMark,
	makeupPic,
	spotAt,
	faceSpot,
	toned,
} from '../z/makeup.js';
import { mix } from './colour.js';
import { pagesOf } from './find.js';

const N = 144;
const BACK = '#3a3f52';
const SPOT = [
	['face', 'Face', 'face'],
	['neck', 'Neck', 'bust'],
	['nape', 'Back of neck', 'bust'],
	['shoulder', 'Shoulders', 'bust'],
	['upperarm', 'Upper arms', 'chest'],
	['forearm', 'Forearms', 'chest'],
	['hand', 'Hands', 'chest'],
	['thigh', 'Thighs', 'legs'],
	['shin', 'Shins', 'legs'],
];
const baseOf = z => z.replace(/[LR]$/, '');
const paired = z => /[LR]$/.test(z);
const GROUPS = [...new Set(Object.values(MARKSHAPES).map(q => q.group))];
// For the search page: what to look for, and where it is
export const skinItems = [
	...Object.entries({
		shadow: 'eye makeup lid',
		liner: 'eye makeup line wing',
		lips: 'lip colour gloss makeup',
		blush: 'cheeks rosy makeup',
		glow: 'shine makeup',
		freckles: 'spots skin',
		mole: 'mole dot spot',
		gems: 'jewels rhinestones sparkle',
		nails: 'nail polish fingers hands',
	}).map(([k, words]) => ({
		label: MAKEUP[k].n,
		words,
		page: ['face', 'makeup'],
		ready: S => {
			state(S).kind = k;
		},
	})),
	...GROUPS.map(g => ({
		label:
			g === 'Everyday'
				? 'Bandages and war paint'
				: g === 'Natural'
					? 'Birthmarks'
					: g === 'Patterns'
						? 'Skin patterns'
						: g,
		words:
			Object.values(MARKSHAPES)
				.filter(q => q.group === g)
				.map(q => q.n)
				.join(' ')
				.toLowerCase() + ' skin mark body',
		page: ['body', 'skinmarks'],
		ready: S => {
			state(S).group = g;
		},
	})),
	{
		label: 'Skin undertone and sheen',
		words: 'cool warm dewy flush skin finish',
		page: ['body', 'skinmarks'],
		ready: S => {
			state(S).group = 'Skin';
		},
	},
];
// Ready-made markings that the Makeup page does better
export const REPLACED = ['freckles', 'blush', 'blushnose', 'mole', 'molelip', 'liner', 'shadow'];
// What is open on the two pages. Not part of the character
const state = S =>
	(S.skinpages ||= { kind: 'shadow', mole: 0, group: 'Tattoos', mark: 0, add: false, bare: true, keep: {} });
let clothes = null;
const garb = () =>
	(clothes ||= [
		...new Set([
			...['top', 'legs', 'gear'].flatMap(t => pagesOf(t).flatMap(p => p.slots)),
			'neck',
			'necklace',
			'mask',
		]),
	].filter(i => !/^mech/.test(i)));

export function skinPages(K, ui) {
	const { el, S, edit, toast, view } = K;
	const { page, chips, choices, h3, note, fine, range, none, strip, dock, body, marksNow } = ui;
	const st = state(S);
	const board = f => {
		const c = el('canvas', { width: N, height: N, class: 'pic' });
		f(c.getContext('2d'));
		return c;
	};
	const beast = () => S.cfg.headform.s !== 'none';
	const skin = () =>
		S.cfg.coat.s !== 'none' ? S.cfg.coat.c[0] : toned(S.cfg.skin.c[0], S.cfg.skinlook?.under);
	const fits = (k, s) => !beast() || k === 'nails' || BEASTLY({ k, s: s || 'third' });
	const line = c => {
		c.classList.add('line');
		requestAnimationFrame(() => {
			const b = c.querySelector('[aria-pressed=true]');
			if (b) c.scrollLeft = b.offsetLeft - c.offsetLeft - (c.clientWidth - b.offsetWidth) / 2;
		});
		return c;
	};
	const redo = () => {
		body(true);
		dock();
	};

	const onHead = q => (q.key === 'body' && /Face|Eye/.test(q.name)) || (beast() && /^head/.test(q.key));

	// makeup
	const worn = k => S.cfg.makeup.filter(q => q.k === k);
	const single = k => !MAKEUP[k].many;
	const now = k => {
		const l = worn(k);
		return MAKEUP[k].move ? l[Math.min(st.mole, l.length - 1)] : l[0];
	};
	const how = k => (k === 'nails' ? 'build' : 'marks');
	const sheer = () => st.kind === 'lips' && !now('lips') && !!S.cfg.lips.on;
	const fresh = (k, s) => ({ ...newMakeup(k, s, skin()), ...(st.keep[k] || {}) });
	const put = (k, s) => {
		const q = now(k);
		if (q) st.keep[k] = { c: q.c, c2: q.c2, a: q.a };
		if (single(k))
			edit(c => {
				c.makeup = c.makeup.filter(o => o.k !== k);
				if (k === 'lips') c.lips.on = s === 'sheer' ? 1 : 0;
				if (MAKEUP[k].styles[s]) c.makeup.push(fresh(k, s));
			}, how(k));
		else if (!MAKEUP[k].move)
			edit(c => {
				c.makeup =
					s === 'none'
						? c.makeup.filter(o => o.k !== k)
						: c.makeup.some(o => o.k === k && o.s === s)
							? c.makeup.filter(o => o.k !== k || o.s !== s)
							: [...c.makeup, fresh(k, s)];
			}, how(k));
		else if (s === 'none' || (q && q.s === s)) {
			if (q)
				edit(c => {
					c.makeup.splice(c.makeup.indexOf(q), 1);
				}, how(k));
			st.mole = 0;
		} else if (q && !st.add)
			edit(() => {
				q.s = s;
			}, how(k));
		else addMole(s);
		redo();
	};
	const addMole = (s, at) => {
		if (S.cfg.makeup.length >= 24) return toast('That is as much makeup as fits.');
		edit(c => {
			c.makeup.push({ ...fresh('mole', s), ...at });
		}, 'marks');
		st.mole = worn('mole').length - 1;
		st.add = false;
	};
	const tilePic = (k, s) => {
		const q = now(k) || fresh(k, s);
		const o = {
			...q,
			s: s === 'sheer' ? 'matte' : s,
			a: s === 'sheer' ? 0.45 : k === 'blush' || k === 'freckles' ? Math.max(0.7, q.a) : q.a,
			...(s === 'sheer' ? { c: S.cfg.lips.c } : {}),
		};
		return board(g => makeupPic(K.hero(), o, g, N, skin()));
	};
	const makeup = {
		id: 'makeup',
		n: 'Makeup',
		ic: 'palette',
		zone: 'face',
		dock: () => {
			const k = st.kind;
			const q = now(k);
			if (sheer())
				return {
					cols: ['Lips'],
					get: () => S.cfg.lips.c,
					set: (i, h) => {
						S.cfg.lips.c = h;
					},
					how: marksNow,
				};
			if (!q || !fits(k, q.s)) return null;
			const two = MAKEUP[k].cols.length > 1 && !(k === 'lips' && /matte|gloss/.test(q.s));
			return {
				cols: two ? MAKEUP[k].cols : MAKEUP[k].cols.slice(0, 1),
				get: i => {
					const o = now(k) || q;
					return i ? o.c2 : o.c;
				},
				set: (i, h) => {
					for (const o of MAKEUP[k].move ? [now(k)] : worn(k)) {
						if (!o) continue;
						if (i) o.c2 = h;
						else {
							if (k === 'nails' && o.c2 === o.c) o.c2 = h;
							o.c = h;
						}
					}
				},
				how: k === 'nails' ? undefined : marksNow,
			};
		},
		make: () => {
			if (!fits(st.kind)) st.kind = 'blush';
			const k = st.kind;
			const Q = MAKEUP[k];
			const q = now(k);
			const any = S.cfg.makeup.length || S.cfg.lips.on;
			const list = [
				['none', 'None', none()],
				...(k === 'lips' ? [['sheer', 'Sheer', tilePic(k, 'sheer')]] : []),
				...Object.entries(Q.styles)
					.filter(([s]) => fits(k, s))
					.map(([s, t]) => [s, t.n, tilePic(k, s)]),
			];
			const on = s => {
				const o = now(k);
				return s === 'none'
					? !worn(k).length && !(k === 'lips' && S.cfg.lips.on)
					: s === 'sheer'
						? sheer()
						: Q.many && !Q.move
							? worn(k).some(p => p.s === s)
							: !!o && o.s === s && !(Q.move && st.add);
			};
			const moles = Q.move && worn(k).length;
			const rows = [];
			if (q && k !== 'nails')
				rows.push(
					range(
						'Strength',
						() => now(k)?.a ?? 1,
						v => {
							for (const o of Q.move ? [now(k)] : worn(k)) if (o) o.a = v;
						},
						Q.a,
						0.1,
						marksNow,
					),
				);
			if (Q.move && q)
				rows.push(
					range(
						'Sideways',
						() => now(k)?.x ?? 0,
						v => {
							const o = now(k);
							if (o) o.x = v;
						},
						0,
						-1,
						marksNow,
					),
					range(
						'Up and down',
						() => now(k)?.y ?? 0,
						v => {
							const o = now(k);
							if (o) o.y = v;
						},
						0,
						-1,
						marksNow,
					),
				);
			return page(
				line(
					chips(
						Object.entries(MAKEUP)
							.filter(([i]) => fits(i))
							.map(([i, t]) => [i, t.n]),
						i => i === k,
						i => {
							st.kind = i;
							st.add = false;
							view.zone = i === 'nails' ? 'chest' : 'face';
							view.gz = 1;
							redo();
						},
					),
				),
				beast() &&
					note('Eye makeup and lipstick are for human faces. They come back if you change the head.'),
				k === 'nails' && S.cfg.pawhands.s !== 'none' && note('Paws have no nails to paint.'),
				k === 'nails' &&
					ui.gloves &&
					el('button', {
						class: 'wideb',
						textContent: 'Half and long gloves are here',
						onclick: () => ui.gloves(),
					}),
				choices(list, on, s => put(k, s)),
				Q.move && note(q ? 'Tap the face to move it.' : 'Pick one, or tap the face to add one.'),
				moles
					? chips(
							[...worn(k).map((_, i) => [i, 'Spot ' + (i + 1)]), ['add', 'Add another']],
							i => (st.add ? i === 'add' : i === Math.min(st.mole, moles - 1)),
							i => {
								if (i === 'add') st.add = true;
								else {
									st.mole = i;
									st.add = false;
								}
								redo();
							},
						)
					: null,
				fine(rows),
				any
					? el(
							'div',
							{ class: 'chips' },
							el('button', {
								textContent: 'Take all makeup off',
								onclick: () => {
									const nails = worn('nails').length;
									edit(
										c => {
											c.makeup = [];
											c.lips.on = 0;
										},
										nails ? 'build' : 'marks',
									);
									st.mole = 0;
									redo();
									strip();
								},
							}),
						)
					: null,
			);
		},
		tap: q => {
			if (st.kind !== 'mole' || !K.hero()) return false;
			if (!onHead(q)) {
				toast('Tap bare skin on the face.');
				return true;
			}
			const at = faceSpot(K.hero(), q.rest, true);
			const o = now('mole');
			if (o && !st.add)
				edit(() => {
					Object.assign(o, at);
				}, 'marks');
			else addMole(st.add ? o?.s || 'dot' : 'dot', at);
			redo();
			return true;
		},
	};

	// marks on the skin
	const marks = () => S.cfg.bodymarks;
	const sel = () => (st.add ? null : marks()[Math.min(st.mark, marks().length - 1)]);
	const go = z => {
		const p = SPOT.find(q => q[0] === baseOf(z));
		if (!p) return;
		view.zone = p[2];
		view.gz = 1;
		const g = z === 'nape' ? Math.PI : 0.32;
		view.gy = g + Math.round((view.yaw - g) / (Math.PI * 2)) * Math.PI * 2;
	};
	// A shape on a piece of skin, wrapped shapes from edge to edge
	const shapePic = s =>
		board(g => {
			const T = MARKSHAPES[s];
			const q = sel();
			const mine = q?.s === s;
			const c = skin();
			const G = g.createLinearGradient(0, 0, N, 0);
			g.fillStyle = BACK;
			g.fillRect(0, 0, N, N);
			G.addColorStop(0, mix(c, '#7a3a3a', 0.22));
			G.addColorStop(0.3, c);
			G.addColorStop(0.75, c);
			G.addColorStop(1, mix(c, '#7a3a3a', 0.3));
			g.fillStyle = G;
			g.beginPath();
			g.roundRect(14, -20, N - 28, N + 40, 8);
			g.fill();
			g.clip();
			g.translate(N / 2, N / 2);
			g.scale(T.wrap ? 58 : 46, T.wrap ? 58 : 46);
			const d = mine ? q : newMark(s, 'face', c);
			drawMark(g, s, d.c, d.c2);
		});
	const lookPic = k =>
		board(g => {
			const l = S.cfg.skinlook;
			const u = { cool: -0.8, even: 0, warm: 0.8 }[k] ?? l.under;
			const c = toned(S.cfg.skin.c[0], u);
			g.fillStyle = BACK;
			g.fillRect(0, 0, N, N);
			const G = g.createLinearGradient(0, 24, 0, 120);
			G.addColorStop(0, c);
			G.addColorStop(0.6, c);
			G.addColorStop(1, mix(c, '#7a3a3a', 0.3));
			g.fillStyle = G;
			g.beginPath();
			g.roundRect(-20, 40, 150, 64, 32);
			g.fill();
			g.clip();
			if (k === 'flush')
				for (const x of [112, 44]) {
					const R = g.createRadialGradient(x, 66, 2, x, 66, 34);
					R.addColorStop(0, mix(c, '#e0405a', 0.5));
					R.addColorStop(1, c + '00');
					g.fillStyle = R;
					g.fillRect(0, 0, N, N);
				}
			if (k === 'dip') {
				const D = g.createLinearGradient(36, 0, 112, 0);
				D.addColorStop(0, l.dipc + '00');
				D.addColorStop(1, l.dipc);
				g.fillStyle = D;
				g.fillRect(0, 0, N, N);
			}
			if (k === 'sheen') {
				g.strokeStyle = 'rgba(255,255,255,.75)';
				g.lineWidth = 8;
				g.lineCap = 'round';
				g.beginPath();
				g.moveTo(10, 56);
				g.lineTo(98, 56);
				g.stroke();
			}
		});
	const pick = s => {
		const q = sel();
		if (s === 'none' || (q && q.s === s)) {
			if (q) {
				edit(c => {
					c.bodymarks.splice(c.bodymarks.indexOf(q), 1);
				}, 'marks');
				st.mark = Math.max(0, marks().length - 1);
			}
			st.add = false;
		} else if (q)
			edit(() => {
				const d = newMark(s, q.z, skin());
				Object.assign(q, { s, c: d.c, c2: d.c2, w: d.w });
			}, 'marks');
		else if (marks().length >= 10) toast('Ten marks is the most a character can have.');
		else {
			const z = st.last || 'forearmL';
			edit(c => {
				c.bodymarks.push({ ...newMark(s, z, skin()), m: 1 });
			}, 'marks');
			st.mark = marks().length - 1;
			st.add = false;
			go(z);
		}
		redo();
	};

	const onFace = (at, q) =>
		at.z !== 'face'
			? at
			: { ...at, x: Math.abs(at.x) < 0.16 ? 0 : at.x, w: q.z === 'face' ? q.w : Math.min(q.w, 0.4) };
	const place = b => {
		const q = sel();
		if (!q) return;
		const side = paired(q.z) ? q.z.slice(-1) : 'L';
		const z = /^(face|neck|nape)$/.test(b) ? b : b + side;
		edit(() => {
			Object.assign(q, onFace({ z, x: START[b]?.[0] || 0, y: START[b]?.[1] || 0 }, q));
		}, 'marks');
		st.last = z;
		go(z);
		redo();
	};
	const side = v => {
		const q = sel();
		if (!q) return;
		edit(() => {
			q.m = v === 'both' ? 1 : 0;
			if (v !== 'both') {
				if (paired(q.z)) q.z = baseOf(q.z) + v;
				else q.x = Math.abs(q.x) * (v === 'L' ? 1 : -1);
			}
		}, 'marks');
	};
	const sideNow = () => {
		const q = sel();
		return !q ? '' : q.m ? 'both' : paired(q.z) ? q.z.slice(-1) : q.x < 0 ? 'R' : 'L';
	};
	const look = (k, v, how = 'marks') =>
		edit(c => {
			c.skinlook[k] = v;
		}, how);
	const slide = (n, k, lo, how) =>
		range(
			n,
			() => S.cfg.skinlook[k],
			v => {
				S.cfg.skinlook[k] = v;
			},
			0,
			lo,
			how || marksNow,
		);
	const skinPart = () => {
		const l = () => S.cfg.skinlook;
		return [
			h3('Undertone'),
			choices(
				[
					['cool', 'Cool', lookPic('cool')],
					['even', 'Plain', lookPic('even')],
					['warm', 'Warm', lookPic('warm')],
				],
				k => k === (l().under < -0.05 ? 'cool' : l().under > 0.05 ? 'warm' : 'even'),
				k => {
					look('under', { cool: -0.8, even: 0, warm: 0.8 }[k], 'tint');
					strip();
				},
			),
			h3('Finish'),
			choices(
				[
					['sheen', 'Sheen', lookPic('sheen')],
					['flush', 'Rosy joints', lookPic('flush')],
					['dip', 'Coloured hands', lookPic('dip')],
				],
				k => l()[k] > 0.02,
				k => {
					look(k, l()[k] > 0.02 ? 0 : { sheen: 0.6, flush: 0.7, dip: 0.8 }[k]);
					dock();
				},
			),
			fine([
				slide('Undertone', 'under', -1, K.tint),
				slide('Sheen', 'sheen', 0),
				slide('Rosy joints', 'flush', 0),
				slide('Coloured hands and feet', 'dip', 0),
			]),
		];
	};
	const shapePart = () => {
		const q = sel();
		const L = marks();
		const w0 = q ? MARKSHAPES[q.s].w : 1;
		const set = f => v => {
			const o = sel();
			if (o) f(o, v);
		};
		const rows = q
			? [
					range(
						'Size',
						() => {
							const o = sel();
							return o ? Math.log2(o.w / MARKSHAPES[o.s].w) / 1.4 : 0;
						},
						set((o, v) => {
							o.w = Math.min(1.5, Math.max(0.1, MARKSHAPES[o.s].w * 2 ** (v * 1.4)));
						}),
						0,
						-1,
						marksNow,
					),
					range(
						'Turn',
						() => (sel()?.r || 0) / 180,
						set((o, v) => {
							o.r = Math.round(v * 180);
						}),
						0,
						-1,
						marksNow,
					),
					range(
						'Strength',
						() => sel()?.a ?? 1,
						set((o, v) => {
							o.a = v;
						}),
						1,
						0.1,
						marksNow,
					),
					range(
						'Up and down',
						() => sel()?.y || 0,
						set((o, v) => {
							o.y = v;
						}),
						0,
						-1,
						marksNow,
					),
					range(
						q.z === 'face' ? 'Sideways' : 'Around',
						() => sel()?.x || 0,
						set((o, v) => {
							o.x = v;
						}),
						0,
						-1,
						marksNow,
					),
				]
			: [];
		return [
			choices(
				[
					['none', 'None', none()],
					...Object.entries(MARKSHAPES)
						.filter(e => e[1].group === st.group)
						.map(([s, T]) => [s, T.n, shapePic(s)]),
				],
				s => (sel()?.s || 'none') === s,
				pick,
			),
			note(
				q
					? 'Tap a bare spot on your character to move it there.'
					: 'Pick a mark, then tap a bare spot on your character.',
			),
			L.length
				? chips(
						[
							...L.map((m, i) => [
								i,
								L.filter(o => o.s === m.s).length > 1 ? MARKSHAPES[m.s].n + ' ' + (i + 1) : MARKSHAPES[m.s].n,
							]),
							['add', 'Add another'],
						],
						i => (st.add ? i === 'add' : i === Math.min(st.mark, L.length - 1)),
						i => {
							if (i === 'add') st.add = true;
							else {
								st.mark = i;
								st.add = false;
								st.group = MARKSHAPES[marks()[i].s].group;
								go(marks()[i].z);
							}
							redo();
						},
					)
				: null,
			...(q
				? [
						h3('Where'),
						line(chips(SPOT, b => baseOf(sel()?.z || '') === b, place)),
						/^(neck|nape)$/.test(q.z)
							? null
							: chips(
									[
										['both', 'Both sides'],
										['L', 'Left only'],
										['R', 'Right only'],
									],
									v => sideNow() === v,
									side,
								),
					]
				: []),
			fine(rows),
			note('Clothes make room while you are on this page.'),
			chips(
				[
					[true, 'Without clothes'],
					[false, 'With clothes'],
				],
				v => st.bare === v,
				v => {
					st.bare = v;
					at('skinmarks');
				},
			),
			L.length > 1
				? el(
						'div',
						{ class: 'chips' },
						el('button', {
							textContent: 'Take all marks off',
							onclick: () => {
								edit(c => {
									c.bodymarks = [];
								}, 'marks');
								st.mark = 0;
								st.add = false;
								redo();
								strip();
							},
						}),
					)
				: null,
		];
	};
	const skinmarks = {
		id: 'skinmarks',
		n: 'Skin marks',
		ic: 'sparkle',
		zone: 'full',
		dock: () => {
			if (st.group === 'Skin')
				return {
					cols: S.cfg.skinlook.dip > 0.02 ? ['Skin', 'Hands'] : ['Skin'],
					get: i => (i ? S.cfg.skinlook.dipc : S.cfg.skin.c[0]),
					set: (i, h) => {
						if (i) S.cfg.skinlook.dipc = h;
						else S.cfg.skin.c[0] = h;
					},
					list: ui.skins().list,
				};
			const q = sel();
			if (!q) return null;
			const T = MARKSHAPES[q.s];
			return {
				cols:
					T.c[0] === T.c[1] && !/bands|bandage|peaks/.test(q.s) ? ['Colour'] : ['Colour', 'Second colour'],
				get: i => {
					const o = sel() || q;
					return i ? o.c2 : o.c;
				},
				set: (i, h) => {
					const o = sel();
					if (o) o[i ? 'c2' : 'c'] = h;
				},
				how: marksNow,
			};
		},
		make: () =>
			page(
				line(
					chips(
						[['Skin', 'Skin tone'], ...GROUPS.map(g => [g, g])],
						g => g === st.group,
						g => {
							st.group = g;
							if (g !== 'Skin' && sel() && MARKSHAPES[sel().s].group !== g) st.add = false;
							redo();
						},
					),
				),
				...(st.group === 'Skin' ? skinPart() : shapePart()),
			),
		tap: q => {
			if (st.group === 'Skin') return false;
			const o = sel();
			if (!o) {
				if (q.key !== 'body') return false;
				toast('Pick a mark first, then tap the spot.');
				return true;
			}
			if (q.key !== 'body' && !onHead(q)) {
				toast('Something covers that spot. Tap bare skin, or pick a place under Where.');
				return true;
			}
			const at = onHead(q) ? faceSpot(K.hero(), q.rest) : spotAt(K.hero(), q.rest);
			if (!at) {
				toast('Marks go on the face, neck, arms and legs.');
				return true;
			}
			edit(() => {
				Object.assign(o, onFace(at, o));
			}, 'marks');
			st.last = at.z;
			redo();
			return true;
		},
	};
	// Clothes make room while the skin page is open, so a new mark can be seen
	const at = id => {
		const v = id === 'skinmarks' && st.bare;
		if (v === !!S.aside) return;
		S.aside = v ? garb().filter(i => S.cfg[i]) : null;
		K.show();
	};
	return { makeup, skinmarks, at };
}
