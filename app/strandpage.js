// Hair lock by lock: any hairstyle opened into its strands (z/strands.js), picked, brushed over, dragged, cut and coloured
import * as THREE from 'three';
import { hairOf } from './parts.js';
import { makeRoom } from './room.js';
import { workPose } from './workpose.js';
import { makeLens } from './lens.js';
import { makeHints, faceBox } from './hints.js';
import { tailDots } from './tailpage.js';
import { headDots, pullDots } from './hornpage.js';
import {
	openHead,
	unpack,
	pack,
	hitStrand,
	placesOf,
	pull,
	trim,
	shift,
	plant,
	sweep,
	comb,
	straighten,
	join,
	split,
	rise,
	wedges,
	plantFan,
	freeBundle,
	layer,
	together,
	shave,
	isClose,
	headAngles,
	previewStrands,
	MAXSTRANDS,
	TIES,
	MAXTIES,
	tiesOf,
	tie,
	retie,
	untie,
	tieSpot,
	tiePlaces,
	slideTo,
	MADE,
	madeOf,
	remake,
	wholeOf,
	drawnAt,
	drawn,
} from '../z/strands.js';
import { Still } from '../z/placed.js';

export function strandPage(K, PN, { el, ib, note, page, h3, cast, go, close }) {
	const { $, S, show, commit, toast, view } = K;
	const box = $('handles');
	const stage = $('stage');
	const V = new THREE.Vector3();
	const MARK = '#ffb02e';
	const HEX = /^#[0-9a-f]{6}$/i;
	const lim = (v, a, b) => Math.min(b, Math.max(a, v));
	let bare = false;
	let L = [];
	let seen = '';
	let sel = new Set();
	let side = 1;
	let small = false;
	let playing = false;
	let mode = 'pick';
	let many = false;
	let ends = 'blunt';
	let add = 1;
	let reach = 0.16;
	let high = 0.5;
	let on = false;
	let drag = null;
	let redraw = () => {};
	const tips = (K.tips ||= makeHints(stage));
	K.reshape = () => (S.cfg.strands ? start() : openUp()); // the button on the haircuts page: one tap and the hair is open
	const dots = tailDots(K);
	const all = {
		bendTail: dots,
		bendHorns: headDots(K, 'horns'),
		bendEars: headDots(K, 'ears'),
		bendHat: headDots(K, 'hat'),
		pullEars: pullDots(K, 'earspull'),
		pullHorns: pullDots(K, 'hornspull'),
	};
	for (const k in all)
		K[k] = () => {
			const was = all[k].on;
			for (const q in all) all[q].stop();
			if (!was) all[k].start();
		};
	const room = (K.room ||= makeRoom({ view, size: () => K.size() }));
	const busy = v => room.drawing(v);
	const load = () => {
		const t = S.cfg.strands || '';
		if (t !== seen) {
			L = unpack(t);
			seen = t;
		}
		for (const i of sel) if (i >= L.length) sel.delete(i);
	};
	// drawing a lock: made of what, how wide, the line that can be gone on with, and the finger that draws
	let byHand = false;
	let made = 'lock';
	let broad = 0.022;
	let line1 = null;
	let pen = null;
	const wholes = () => {
		const seen1 = new Set();
		let n = 0;
		for (const i of sel)
			if (!seen1.has(i)) {
				n++;
				for (const k of wholeOf(L, i)) seen1.add(k);
			}
		return n;
	};
	// the tie in hand: its number, the side of the head, and the finger that slides it
	let ring = 0;
	let ringSide = 1;
	let rd = null;
	const held = () => tiesOf(L).find(q => q.t.id === ring);
	const take = (id, sd = 1) => {
		ring = id;
		ringSide = sd;
		sel = new Set();
		many = false;
	};
	const change = (more, last) => {
		const q = held();
		if (!q) return;
		L = retie(L, ring, more);
		if (last) {
			save();
			redraw();
		} else previewStrands(K.hero(), L, new Set(q.of));
	};
	// the picked locks are shown in one bright colour until something is done with them
	const paint = (mark = true) => {
		const h = K.hero();
		if (h && L.length)
			previewStrands(h, mark ? L.map((s, i) => (sel.has(i) ? { ...s, c: MARK, ci: MARK } : s)) : L, sel);
	};
	const still = () => {
		if (!on || playing) return;
		K.calm?.(true);
		workPose.on('hair');
	};
	const later = () =>
		K.settled?.().then(() => {
			if (!on) return;
			still();
			/* a new build starts its lively idle again */ if (!drag && !playing) paint();
		});
	const save = () => {
		seen = pack(L);
		if (L.length) S.cfg.strands = seen;
		else delete S.cfg.strands;
		show();
		commit();
		later();
	};
	const each = f => {
		L = L.map((s, i) => (sel.has(i) ? f(s, i) : s));
	};
	const first = () => L[[...sel][0]];
	const full = () => toast('That is all ' + MAXSTRANDS + ' locks. Delete one to add another.');

	// opening
	function openUp() {
		const h = K.hero();
		if (!h) return;
		const B = h.av.B;
		const [hair, scale, shape] = hairOf(S.cfg, B.J, B);
		const t = openHead(hair, B.J, B, scale, shape);
		if (!t) {
			if (['fringe', 'sidelocks', 'backhair', 'hx1', 'hx2', 'hx3'].some(k => S.cfg[k].s !== 'none')) {
				toast('This hair has no locks to open.');
				return;
			}
			bare = true;
			sel = new Set();
			start();
			return;
		}
		S.cfg.strands = t;
		sel = new Set();
		show();
		commit();
		start();
	}
	function backTo() {
		delete S.cfg.strands;
		seen = '';
		L = [];
		sel = new Set();
		show();
		commit();
		close();
		toast('Back to the ready hairstyle. Undo brings your locks back.');
	}

	// the page
	const COLS = [
		[0, 'Hair'],
		[1, 'Tips'],
		[2, 'Streak'],
		[3, 'Underneath'],
	];
	const REG = [0, 13, 5, 4];
	const lit = () => !!S.cfg.hair.o.inner || S.cfg.hair.o.two === 'under';
	const eff = v => (v === 4 && !lit() ? 0 : v);
	const colOf = (s, inside) => {
		const own = inside ? s.ci : s.c;
		if (own) return own;
		const i = REG.indexOf(eff(inside ? s.inn : s.reg));
		return S.cfg.hair.c[i < 0 ? 0 : i] || S.cfg.hair.c[0];
	};
	function tipColours() {
		const q = first();
		const set = v => {
			each(s => {
				if (s.as !== 'lock') return s;
				const { ct, at, ...r } = s;
				return v ? { ...r, ct: v, at: at ?? 0.5 } : r;
			});
		};
		const HX = i => S.cfg.hair.c[i] || S.cfg.hair.c[0];
		const off = el(
			'button',
			{
				class: 'dot',
				onclick: () => {
					set('');
					save();
					redraw();
				},
			},
			el('i', { style: 'background:none;box-shadow:inset 0 0 0 2px var(--line)' }),
			el('span', { textContent: 'None' }),
		);
		off.setAttribute('aria-pressed', !q.ct);
		const i = el('input', {
			type: 'color',
			value: HEX.test(q.ct || '') ? q.ct : '#f0dca8',
			'aria-label': 'Any colour for the tip',
			oninput: () => {
				set(i.value);
				paint(false);
			},
			onchange: () => {
				set(i.value);
				save();
				redraw();
			},
		});
		return el(
			'div',
			{ class: 'lockc' },
			off,
			COLS.map(([c, t]) => {
				const b = el(
					'button',
					{
						class: 'dot',
						onclick: () => {
							set(HX(c));
							save();
							redraw();
						},
					},
					el('i', { style: 'background:' + HX(c) }),
					el('span', { textContent: t }),
				);
				b.setAttribute('aria-pressed', q.ct === HX(c));
				return b;
			}),
			el('label', { class: 'sw' }, 'Any colour', i),
		);
	}
	function colours(inside) {
		const q = first();
		const pick = (reg, own) => {
			each(s => (inside ? { ...s, inn: reg ?? s.inn, ci: own } : { ...s, reg: reg ?? s.reg, c: own }));
		};
		return el(
			'div',
			{ class: 'lockc' },
			COLS.map(([i, t]) => {
				const b = el(
					'button',
					{
						class: 'dot',
						onclick: () => {
							if (i === 3 && !lit()) {
								S.cfg.hair.o.inner = 1;
								L = L.map(s => ({
									...s,
									inn: s.inn === 4 ? 0 : s.inn,
									reg: s.reg === 4 ? 0 : s.reg,
								})); /* the other locks keep the look they had */
							}
							pick(REG[i]);
							save();
							redraw();
						},
					},
					el('i', { style: 'background:' + (S.cfg.hair.c[i] || S.cfg.hair.c[0]) }),
					el('span', { textContent: t }),
				);
				b.setAttribute('aria-pressed', !(inside ? q.ci : q.c) && eff(inside ? q.inn : q.reg) === REG[i]);
				return b;
			}),
			(() => {
				const c = colOf(q, inside);
				const i = el('input', {
					type: 'color',
					value: HEX.test(c) ? c : '#888888',
					'aria-label': inside ? 'Any colour inside' : 'Any colour outside',
					oninput: () => {
						pick(undefined, i.value);
						paint(false);
					},
					onchange: () => {
						save();
						redraw();
					},
				});
				return el('label', { class: 'sw' }, 'Any colour', i);
			})(),
		);
	}
	// small pictures of the four kinds, in the colour of the hair
	const DRAWN = {
		lock: '<path d="M17 5Q9 24 15 43Q30 30 31 5Z" fill="currentColor"/>',
		plait:
			'<path d="M24 4L34 12L24 20L14 12ZM24 16L34 24L24 32L14 24ZM24 28L33 35L24 42L15 35Z" fill="currentColor"/><path d="M14 12L24 20L34 12M14 24L24 32L34 24" fill="none" stroke="#0007" stroke-width="2"/>',
		twist:
			'<rect x="17" y="4" width="14" height="40" rx="7" fill="currentColor"/><path d="M17 14L31 7M17 24L31 17M17 34L31 27M18 43L31 37" stroke="#0007" stroke-width="2.5"/>',
		curl: '<path d="M20 4C36 8 36 17 22 19C10 21 12 30 25 31C37 32 34 42 22 44" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
	};
	function madeRow(get, set) {
		return el(
			'div',
			{ class: 'three four madeof' },
			Object.keys(MADE).map(k => {
				const b = el('button', { onclick: () => set(k) });
				b.innerHTML = `<svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true" style="color:${HEX.test(S.cfg.hair.c[0]) ? S.cfg.hair.c[0] : '#8a90a4'};background:#5b6583;border-radius:6px">${DRAWN[k]}</svg>`;
				b.append(el('span', { textContent: MADE[k] }));
				b.setAttribute('aria-pressed', get() === k);
				return b;
			}),
		);
	}
	function wide() {
		const lo = Math.log(0.004);
		const hi = Math.log(0.06);
		const i = el('input', {
			type: 'range',
			min: 0,
			max: 1,
			step: 0.01,
			value: (Math.log(broad) - lo) / (hi - lo),
			'aria-label': 'Width of the drawn lock',
			oninput: () => {
				broad = Math.exp(lo + (hi - lo) * i.value);
				f();
			},
			onchange: () => {
				if (line1) relay();
			},
		});
		const f = () => i.style.setProperty('--f', i.value * 100 + '%');
		f();
		return el('div', { class: 'sl two' }, el('span', { textContent: 'Width' }), i);
	}
	// the drawn line becomes locks, anew every time something about it changes
	function relay() {
		const old = new Set(line1.of);
		const l = drawn(line1.way, K.hero(), { as: made, w: broad, ...line1.look });
		const rest = L.filter(s => !old.has(s));
		if (!l.length) return false;
		if (rest.length + l.length > MAXSTRANDS) {
			full();
			return false;
		}
		L = [...rest, ...l];
		line1.of = l;
		sel = new Set();
		save();
		line1.text = S.cfg.strands;
		redraw();
		return true;
	}
	function tieOptions() {
		const { t, of } = held();
		const c = el('input', {
			type: 'color',
			value: HEX.test(t.c) ? t.c : '#e2b64a',
			'aria-label': 'Any colour for the tie',
			oninput: () => change({ c: c.value }),
			onchange: () => change({ c: c.value }, 1),
		});
		const dot = v => {
			const b = el(
				'button',
				{ class: 'dot', 'aria-label': 'Colour ' + v, onclick: () => change({ c: v }, 1) },
				el('i', { style: 'background:' + v }),
			);
			b.setAttribute('aria-pressed', t.c === v);
			return b;
		};
		return [
			h3('Held by'),
			PN.chips(
				TIES.map((n, k) => [k, n]).sort((a, b) => !a[0] - !b[0]),
				k => held()?.t.k === k,
				k => change({ k }, 1),
			),
			...(t.k
				? [
						el(
							'div',
							{ class: 'lockc' },
							['#e2b64a', '#d4d8e4', '#2a2d38', '#c8443a', '#f4efe4'].map(dot),
							el('label', { class: 'sw' }, 'Any colour', c),
						),
					]
				: []),
			...(of.every(i => L[i].pair)
				? [
						PN.chips(
							[
								[0, 'One in the middle'],
								[1, 'One on each side'],
							],
							k => (held()?.t.two || 0) === k,
							k => change({ two: k }, 1),
						),
					]
				: []),
			el(
				'div',
				{ class: 'three' },
				ib('undo', 'Untie', () => {
					L = untie(L, ring);
					ring = 0;
					save();
					redraw();
					toast('Untied. The locks are as they were.');
				}),
				ib('hand', 'Pick its locks', () => {
					const l = held().of;
					ring = 0;
					sel = new Set(l);
					many = true;
					paint();
					redraw();
				}),
			),
		];
	}
	function slide(name, a, b, get, set, whole) {
		const from = L.map(s => s);
		const i = el('input', {
			type: 'range',
			min: 0,
			max: 1,
			step: 0.01,
			value: lim((get(first()) - a) / (b - a), 0, 1),
			'aria-label': name,
			oninput: () => {
				const v = a + (b - a) * i.value;
				if (whole) {
					const l = [...sel];
					const r = whole(
						l.map(k => from[k]),
						v,
					);
					L = from.map((s, k) => (sel.has(k) ? r[l.indexOf(k)] : s));
				} else L = from.map((s, k) => (sel.has(k) ? set(s, v) : s));
				f();
				paint(false);
			},
			onchange: () => {
				save();
				redraw();
			},
		});
		const f = () => i.style.setProperty('--f', i.value * 100 + '%');
		f();
		return el('div', { class: 'sl two' }, el('span', { textContent: name }), i);
	}
	const ENDS = {
		point: { e: 0, ts: 0.45, cut: 0 },
		blunt: { e: 0.92, ts: 0.9, cut: 0 },
		slant: { e: 0.8, ts: 0.88, cut: 1 },
		wedge: { e: 0.9, ts: 0.9, cut: 2 },
	};
	const endOf = s => (s.cut === 1 ? 'slant' : s.cut === 2 ? 'wedge' : s.e > 0.5 ? 'blunt' : 'point');
	function start() {
		if (!on) {
			view.zone = 'head';
			view.gz = 1;
			view.py = 0;
			K.calm?.(true);
		}
		on = true;
		load();
		const body = el('div', { class: 'sbody' });
		const count = el('span', { class: 'count' });
		const set = (m, t) => {
			mode = m;
			pad();
			redraw();
			if (t) toast(t);
		};
		redraw = () => {
			load();
			const y = body.scrollTop;
			const n = sel.size;
			const q = first();
			count.textContent = L.length + ' of ' + MAXSTRANDS;
			const HINT = {
				pick: n
					? wholes() > 1
						? wholes() + ' locks picked. Drag the square to move their tips.'
						: ''
					: 'Pick a lock and drag its tip.',
				brush: 'Brush over the hair to pick several locks.',
				comb: n
					? 'Stroke over the picked locks to comb them.'
					: 'Stroke over the hair. The locks under your finger turn that way.',
				cut: n
					? 'Draw a line across the picked locks to cut them.'
					: 'Draw a line across the hair. Everything below it is cut off.',
				add: !byHand
					? 'Tap the head to plant a new lock.'
					: line1
						? 'Go on from its end, or draw another one. A finger beside the figure turns it.'
						: 'Draw a line on the head, the neck or the hair. A finger beside the figure turns it.',
				tie: n
					? 'Tap the hair where the picked locks are held.'
					: 'Tap long hair where it is held. To tie only some of it, pick those locks first.',
			};
			if (ring && !held()) ring = 0;
			if (n || mode !== 'pick') ring = 0;
			if (line1 && (mode !== 'add' || !byHand || line1.text !== (S.cfg.strands || ''))) line1 = null;
			if (line1)
				tips.drag(
					'',
					() => (pen ? null : END),
					() => faceBox(K.hero(), K.cam(), stage, THREE),
					'Go on here',
				);
			else if (tips.on && !tips.key) tips.stop();
			const tool = (m, ic, t) => {
				const b = ib(ic, t, () => set(mode === m && m !== 'pick' ? 'pick' : m));
				b.setAttribute('aria-pressed', mode === m);
				return b;
			};
			const kids = [
				...(small || !HINT[mode] ? [] : [note(HINT[mode])]),
				el(
					'div',
					{ class: 'three six' },
					tool('pick', 'hand', 'Pick'),
					tool('brush', 'pen', 'Brush'),
					tool('comb', 'lift', 'Comb'),
					tool('cut', 'line', 'Cut'),
					tool('add', 'plus', 'Add'),
					tool('tie', 'tie', 'Tie'),
				),
			];
			if (small) {
				body.replaceChildren(page(...kids));
				return;
			}
			if (mode === 'cut')
				kids.push(
					h3('What the cut leaves'),
					PN.chips(
						[
							['blunt', 'Blunt'],
							['wedge', 'Uneven'],
							['slant', 'Slanted'],
							['point', 'Pointed'],
						],
						k => ends === k,
						k => {
							ends = k;
							redraw();
						},
					),
				);
			if (mode === 'add')
				kids.push(
					PN.chips(
						[
							[0, 'One lock'],
							[1, 'Draw it'],
						],
						k => +byHand === k,
						k => {
							byHand = !!k;
							redraw();
						},
					),
				);
			if (mode === 'add' && byHand)
				kids.push(
					h3('Made of'),
					madeRow(
						() => made,
						k => {
							made = k;
							if (line1) relay();
							else redraw();
						},
					),
					wide(),
				);
			else if (mode === 'add')
				kids.push(
					h3('How many'),
					PN.chips(
						[
							[1, '1'],
							[3, '3'],
							[6, '6'],
							[12, '12'],
						],
						k => add === k,
						k => {
							add = k;
							redraw();
						},
					),
					h3('How long'),
					PN.chips(
						[
							[0.1, 'Short'],
							[0.16, 'Chin'],
							[0.34, 'Back'],
							[0.7, 'Hips'],
							[1.1, 'Ankles'],
						],
						k => reach === k,
						k => {
							reach = k;
							if (add === 1 && k > 0.16) add = 3;
							redraw();
						},
					),
					h3('Shave an area'),
					PN.chips(
						[
							[0.15, 'Low'],
							[0.5, 'Middle'],
							[0.9, 'High'],
						],
						k => high === k,
						k => {
							high = k;
							redraw();
						},
					),
					el(
						'div',
						{ class: 'three four' },
						[
							['Left', { left: 1 }],
							['Right', { right: 1 }],
							['Back', { back: 1 }],
							['All round', { left: 1, right: 1, back: 1 }],
						].map(([t, w]) =>
							ib('line', t, () => {
								const mix = (a, b) =>
									HEX.test(a) && HEX.test(b)
										? '#' +
											[1, 3, 5]
												.map(i =>
													Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2)
														.toString(16)
														.padStart(2, '0'),
												)
												.join('')
										: undefined;
								const was = new Set(L);
								L = shave(L, w, high, mix(S.cfg.skin.c[0], S.cfg.hair.c[0]));
								/* half skin, half hair */ sel = new Set(
									L.map((s, i) => i).filter(i => !was.has(L[i]) && L[i].h < 0.003),
								);
								many = true;
								mode = 'pick';
								pad();
								save();
								redraw();
								toast('Shaved. The new layer is picked, so you can change its colour.');
							}),
						),
					),
				);
			const back = () => kids.push(ib('undo', 'Back to the ready hairstyle', backTo, 'wideb'));
			if (mode === 'pick') back();
			if (mode === 'pick' && !q && L.length)
				kids.push(
					ib(
						'hand',
						'Pick all',
						() => {
							sel = new Set(L.map((_, i) => i));
							paint();
							redraw();
						},
						'wideb',
					),
				);
			if (ring) kids.push(...tieOptions());
			if (q && mode !== 'add') {
				const pair = [...sel].every(i => L[i].pair);
				const both = ib('flip', 'Both sides', () => {
					twin(!pair);
					save();
					redraw();
				});
				both.setAttribute('aria-pressed', pair);
				const more = ib('grid', 'Several', () => {
					many = !many;
					redraw();
				});
				more.setAttribute('aria-pressed', many);
				kids.push(
					el(
						'div',
						{ class: 'three four' },
						more,
						both,
						ib('plus', 'Copy', () => {
							if (L.length + n > MAXSTRANDS) return full();
							const c = shift(
								[...sel].map(i => L[i]),
								{ turn: 14 },
							).map(s => ({ ...s, pts: s.pts.map(p => [p[0] + 0.012, ...p.slice(1)]) }));
							sel = new Set(c.map((_, i) => L.length + i));
							L = [...L, ...c];
							save();
							redraw();
						}),
						ib('bin', 'Delete', () => {
							L = L.filter((_, i) => !sel.has(i));
							sel = new Set();
							save();
							redraw();
						}),
					),
					h3('Made of'),
					madeRow(
						() => {
							const l = new Set([...sel].map(i => madeOf(L[i])));
							return l.size === 1 ? [...l][0] : '';
						},
						k => {
							each(s => remake(s, k));
							save();
							redraw();
						},
					),
					slide(
						'Width',
						Math.log(0.003),
						Math.log(0.09),
						s => Math.log(s.w),
						(s, v) => ({ ...s, h: (s.h / s.w) * Math.exp(v), w: Math.exp(v) }),
					),
					slide(
						'Thickness',
						0.06,
						1.1,
						s => s.h / s.w,
						(s, v) => ({ ...s, h: s.w * v }),
					),
					...(n > 1
						? [
								slide(
									'Turn',
									-60,
									60,
									() => 0,
									null,
									(l, turn) => shift(l, { turn }),
								),
								slide(
									'Size',
									0.5,
									1.6,
									() => 1,
									null,
									(l, size) => shift(l, { size }),
								),
							]
						: [
								slide(
									'Roll',
									-90,
									90,
									s => s.pts[s.pts.length - 1][3],
									(s, v) => ({
										...s,
										pts: s.pts.map((p, i) => [p[0], p[1], p[2], (v * i) / (s.pts.length - 1)]),
									}),
								),
							]),
					slide(
						'Straight',
						-1,
						1,
						() => 0,
						(s, v) => straighten(s, v),
					),
					...(swingable()
						? [
								slide(
									'How much it swings',
									0,
									1,
									s => {
										const [a, b] = swingRange(s);
										return sways(s) ? lim((b - s.sx) / (b - a), 0, 1) : 0;
									},
									(s, v) => {
										if (!sways(s)) return s;
										const [a, b] = swingRange(s);
										return { ...s, sx: lim(b + (a - b) * v, 0, 1) };
									},
								),
							]
						: []),
					h3('End'),
					PN.chips(
						[
							['point', 'Pointed'],
							['blunt', 'Blunt'],
							['slant', 'Slanted'],
							['wedge', 'Uneven'],
						],
						k => endOf(first() || q) === k,
						k => {
							each(s => ({ ...s, ...ENDS[k] }));
							save();
							redraw();
						},
					),
					...(n > 1
						? [
								h3('Stay together'),
								PN.chips(
									[
										[0, 'Loose'],
										[1, 'One sheet in front'],
										[-1, 'One sheet behind'],
									],
									k => {
										const l = [...sel].map(i => L[i]).filter(Boolean);
										const held = l.length > 1 && l.every(s => s.hold);
										if (!held) return k === 0;
										return k === (l[0].g === 0 ? -1 : 1);
									},
									k => {
										L = together(L, sel, k);
										save();
										redraw();
									},
								),
							]
						: []),
					h3('Colour outside'),
					colours(false),
					h3('Colour inside'),
					colours(true),
					...(q.as === 'lock'
						? [
								h3('Colour of the tip'),
								tipColours(),
								...(q.ct
									? [
											slide(
												'Where it starts',
												0.1,
												0.9,
												s => s.at ?? 0.5,
												(s, v) => (s.ct ? { ...s, at: v } : s),
											),
										]
									: []),
							]
						: []),
					el(
						'div',
						{ class: 'three' },
						n > 1
							? ib('grid', 'Join', () => {
									const l = [...sel];
									const one = join(l.map(i => L[i]));
									L = L.filter((_, i) => !sel.has(i));
									L = [...L, one];
									sel = new Set([L.length - 1]);
									many = false;
									save();
									redraw();
								})
							: ib('grid', 'Split', () => {
									if (L.length >= MAXSTRANDS) return full();
									if (q.as !== 'lock') {
										toast('Only plain locks can be split.');
										return;
									}
									const two = split(q);
									L = [...L.filter((_, i) => !sel.has(i)), ...two];
									sel = new Set([L.length - 2, L.length - 1]);
									many = true;
									save();
									redraw();
								}),
						ib('front', 'In front', () => {
							L = layer(L, sel, 1);
							save();
							redraw();
						}),
						ib('down', 'Behind', () => {
							L = layer(L, sel, -1);
							save();
							redraw();
						}),
						ib('hand', 'Pick all', () => {
							sel = new Set(L.map((_, i) => i));
							paint();
							redraw();
						}),
						ib('close', 'Pick none', () => {
							sel = new Set();
							paint();
							redraw();
						}),
					),
				);
			} else if (mode !== 'pick') back();
			body.replaceChildren(page(...kids));
			body.scrollTop = y;
		};
		mode = bare && !L.length ? 'add' : 'pick';
		const grip = room.grip();
		room.changed = v => {
			small = v;
			view.gz = v ? 0.74 : 1;
			if (on) redraw();
		};
		const play = el('button', {
			textContent: 'Play',
			onclick: () => {
				playing = !playing;
				play.textContent = playing ? 'Stop' : 'Play';
				play.setAttribute('aria-pressed', playing);
				if (playing) {
					workPose.off('hair');
					show();
					K.settled?.().then(() => {
						if (playing) K.calm?.(false);
					});
				} else later();
			},
		});
		go('locks', [
			el(
				'div',
				{},
				grip,
				el(
					'div',
					{ class: 'shead' },
					el('h2', { textContent: 'Locks' }),
					count,
					play,
					el('button', { class: 'hot', textContent: 'Done', onclick: close }),
				),
			),
			body,
		]);
		pad();
		redraw();
		room.on('hair');
		later();
		if (!tips.knows('hair')) {
			workPose.on('hair');
			workPose.now();
			seek();
		}
		K.settled?.().then(() => {
			if (on && !tips.knows('hair')) {
				workPose.on('hair');
				workPose.now();
			}
		});
	}
	// on: one strand for both sides. off: two strands that can go their own way
	function twin(want) {
		const add = [];
		L = L.map((s, i) => {
			if (!sel.has(i) || !!s.pair === want) return s;
			if (want)
				return {
					...s,
					pair: 1,
					pts: s.pts.map(p => (s.pts[s.pts.length - 1][0] < 0 ? [-p[0], p[1], p[2], -p[3]] : p)),
				};
			const { pair, ...one } = s;
			const m = {
				...one,
				...(s.hand ? { hand: -s.hand } : {}),
				pts: s.pts.map(p => [-p[0], p[1], p[2], -p[3]]),
			};
			if (L.length + add.length < MAXSTRANDS) add.push(side > 0 ? m : one);
			return side > 0 ? one : m;
		});
		L = [...L, ...add];
	}

	// tapping
	function tap(x, y) {
		const h = K.hero();
		const r = stage.getBoundingClientRect();
		const on =
			mode === 'pick' &&
			h &&
			tiePlaces(L, h)
				.map(q => ({ ...q, s: px(q.p) }))
				.sort(
					(a, b) =>
						Math.hypot(a.s[0] - x + r.left, a.s[1] - y + r.top) -
						Math.hypot(b.s[0] - x + r.left, b.s[1] - y + r.top),
				)[0];
		if (on && Math.hypot(on.s[0] - x + r.left, on.s[1] - y + r.top) < 20) {
			take(on.id, on.side);
			paint();
			redraw();
			return;
		}
		ring = 0;
		const hit = h && cast(x, y);
		if (!hit) return;
		load();
		if (mode === 'tie') {
			const q = tieSpot(hit, L, h, sel) || (sel.size && tieSpot(hit, L, h));
			if (!q) {
				toast('Nothing hangs there. Tap long hair.');
				return;
			}
			if (tiesOf(L).length >= MAXTIES) {
				toast('That is all ' + MAXTIES + ' ties. Untie one to add another.');
				return;
			}
			const [l, t] = tie(L, q.ids, { at: q.at });
			L = l;
			mode = 'pick';
			take(t.id);
			pad();
			save();
			redraw();
			if (tips.once('hair tie')) toast('Slide the tie along the hair. Two fingers: tighter or looser.', 4600);
			return;
		}
		if (mode === 'add' && byHand) return;
		if (mode === 'add') {
			if (L.length + add > MAXSTRANDS) return full();
			if (add > 1) {
				const l = plantFan(hit, h, add, null, reach);
				const per = Math.ceil(l.length / (l.length > 7 ? 2 : 1));
				const b = freeBundle(L, 0);
				if (!l.length) return;
				L = [...L, ...l.map((s, i) => ({ ...s, b: b + Math.min(2, Math.floor(((i % per) / per) * 3)) }))];
				sel = new Set(l.map((_, i) => L.length - l.length + i));
				many = true;
				mode = 'pick';
				pad();
				save();
				redraw();
				return;
			}
			const s = plant(hit, h, first());
			if (!s) return;
			if (Math.abs(s.pts[0][0]) > 0.015) s.pair = 1;
			if (s.pair && s.pts[0][0] < 0) {
				s.pts = s.pts.map(p => [-p[0], p[1], p[2], -p[3]]);
				side = -1;
			} else side = 1;
			L = [...L, s];
			sel = new Set([L.length - 1]);
			mode = 'pick';
			pad();
			save();
			redraw();
			return;
		}
		const at = hitStrand(hit, L, h);
		if (!at) return;
		const [i, s] = at;
		const all = wholeOf(L, i);
		side = s;
		if (many) {
			const off = sel.has(i);
			for (const k of all) off ? sel.delete(k) : sel.add(k);
		} else sel = new Set(all);
		paint();
		redraw();
	}

	// handles
	const mk = (css, name) => {
		const b = el('button', { 'aria-label': name });
		b.style.cssText = 'display:none';
		b.dataset.k = css;
		const dot = el('i');
		dot.style.cssText = 'position:absolute;pointer-events:none;' + css;
		b.append(dot);
		b.classList.add('strandh');
		box.append(b);
		return b;
	};
	const H = [
		mk('inset:11px;border-radius:50%;background:var(--hot);box-shadow:0 0 0 3px #101116', 'Move the root'),
		mk('inset:14px;border-radius:50%;background:var(--ink);box-shadow:0 0 0 3px #101116', 'Bend the lock'),
		mk('inset:11px;border-radius:5px;background:var(--ink);box-shadow:0 0 0 3px #101116', 'Place the tip'),
		mk(
			'inset:9px 18px;border-radius:4px;background:var(--hot);box-shadow:0 0 0 3px #101116',
			'Make it wider',
		),
	];
	const css = document.createElement('style');
	css.textContent =
		'.three.five{grid-template-columns:repeat(5,minmax(0,1fr))}.three.six{grid-template-columns:repeat(6,minmax(0,1fr))}.three.six button{padding-inline:2px}.madeof button{display:grid;justify-items:center;gap:3px;padding:6px 2px}.three.four{grid-template-columns:repeat(4,minmax(0,1fr))}#handles .strandh::after{content:none}#handles .strandpad{position:absolute;left:0;top:0;touch-action:none;z-index:1;cursor:crosshair}#handles .strandpad svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}';
	document.head.append(css);
	const RING = mk(
		'inset:12px;rotate:45deg;border-radius:4px;background:var(--hot);box-shadow:0 0 0 3px #101116',
		'Slide the tie',
	);
	RING.onpointerdown = e => {
		const q = held();
		const h = K.hero();
		if (!q || !h) return;
		e.preventDefault();
		RING.setPointerCapture(e.pointerId);
		const b = RING.getBoundingClientRect();
		rd = {
			id: e.pointerId,
			dx: b.left + b.width / 2 - e.clientX,
			dy: b.top + b.height / 2 - e.clientY,
			was: q.t.at,
			x: e.clientX,
			y: e.clientY,
			moved: false,
			due: 0,
		};
		busy(true);
		under1(e);
	};
	RING.onpointermove = e => {
		if (!rd || rd.id !== e.pointerId) return;
		under1(e);
		if (!rd.moved && Math.hypot(e.clientX - rd.x, e.clientY - rd.y) < 4) return;
		rd.moved = true;
		const r = stage.getBoundingClientRect();
		rd.at = slideTo(L, K.hero(), ring, ringSide, e.clientX + rd.dx - r.left, e.clientY + rd.dy - r.top, px);
		rd.due ||= requestAnimationFrame(() => {
			if (!rd) return;
			rd.due = 0;
			if (rd.at != null) change({ at: rd.at });
		});
	};
	RING.onpointerup = RING.onpointercancel = e => {
		if (!rd || rd.id !== e.pointerId) return;
		const q = rd;
		cancelAnimationFrame(q.due);
		rd = null;
		lens.off();
		busy(false);
		if (!q.moved || q.at == null) return;
		change({ at: e.type === 'pointerup' ? q.at : q.was }, 1);
	};
	const px = p => {
		V.copy(p).project(K.cam());
		return [((V.x + 1) / 2) * stage.clientWidth, ((1 - V.y) / 2) * stage.clientHeight, V.z];
	};
	const lens = (K.lens ||= makeLens(stage, $('view')));
	const under1 = e => {
		finger = e.pointerType === 'touch';
		if (finger) lens.at(e.clientX, e.clientY);
	};
	let finger = false; /* the magnifier, only under a finger */
	function handles() {
		lens.draw();
		{
			const z =
				on &&
				mode === 'add' &&
				byHand &&
				line1?.of.length &&
				!pen &&
				K.hero() &&
				line1.of[line1.of.length - 1];
			const p = z && placesOf(z, K.hero(), 1, 1);
			const mid1 = p && V2.setFromMatrixPosition(K.hero().av.bones.J_Bip_C_Head.matrixWorld);
			const high = p && K.hero().group.scale.y * 0.1;
			const seen2 =
				p &&
				(() => {
					const a = p[1].clone().sub(mid1);
					a.y -= high;
					const c = K.cam().position.clone().sub(p[1]);
					return p[1].y < mid1.y - high * 0.2 || a.normalize().dot(c.normalize()) > -0.12;
				})();
			const q = seen2 && px(p[1]);
			END.style.display = q ? '' : 'none';
			if (q) END.style.translate = `${q[0].toFixed(1)}px ${q[1].toFixed(1)}px`;
		}
		{
			const q =
				on &&
				ring &&
				mode === 'pick' &&
				K.hero() &&
				tiePlaces(L, K.hero())
					.filter(q => q.id === ring)
					.sort((a, b) => Math.abs(a.side - ringSide) - Math.abs(b.side - ringSide))[0];
			const p = q && px(q.p);
			RING.style.display = p ? '' : 'none';
			if (p) RING.style.translate = `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`;
		}
		const q = on && mode === 'pick' && sel.size && K.hero() ? first() : null;
		for (const n of ['hroot', 'htip']) $(n).hidden = true;
		if (!q) {
			for (const b of H) b.style.display = 'none';
			return;
		}
		const l = placesOf(q, K.hero(), q.pair ? side : 1, 2, L).map(px);
		const one = sel.size === 1;
		const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
		const mid = one && gap(l[0], l[1]) > 42 && gap(l[1], l[2]) > 42;
		const by = mid ? l[1] : l[2];
		const right = by[0] + 42 < stage.clientWidth - 20 && !(gap([by[0] + 42, by[1]], l[0]) < 40);
		const bar = [by[0] + (right ? 42 : -42), by[1], 0];
		[one ? l[0] : null, mid ? l[1] : null, l[2], one ? bar : null].forEach((p, i) => {
			H[i].style.display = p ? '' : 'none';
			if (p) H[i].style.translate = `${p[0].toFixed(1)}px ${p[1].toFixed(1)}px`;
		});
	}
	// the place in the world under a finger, as far from the camera as the handle was
	const under = (x, y, z) => {
		const r = stage.getBoundingClientRect();
		return new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, z).unproject(
			K.cam(),
		);
	};
	// two fingers on the picture: the picked locks get wider or narrower
	const F2 = new Map();
	let two = null;
	let own = false;
	const away = () => Math.hypot(...[0, 1].map(e => [...F2.values()][0][e] - [...F2.values()][1][e])) || 1;
	const cv = $('view');
	const end2 = keep => {
		if (!two) return;
		cancelAnimationFrame(two.due);
		const t = two;
		two = null;
		busy(false);
		if (t.tie) {
			change({ r: keep && t.moved ? t.now : t.r }, 1);
			return;
		}
		if (keep && t.moved) {
			save();
			redraw();
		} else {
			t.from.forEach((s, n) => {
				L[t.l[n]] = s;
			});
			paint(false);
		}
	};
	stage.addEventListener(
		'pointerdown',
		e => {
			if (own || e.pointerType !== 'touch' || e.target !== cv || !on) return;
			F2.set(e.pointerId, [e.clientX, e.clientY]);
			if (F2.size === 2 && mode === 'pick' && ring && held() && !rd) {
				e.stopPropagation();
				own = true;
				cv.dispatchEvent(
					new PointerEvent('pointercancel', { pointerId: [...F2.keys()][0], pointerType: 'touch' }),
				);
				own = false;
				two = { d: away(), r: held().t.r, tie: 1, due: 0, moved: false };
				busy(true);
			} else if (F2.size === 2 && mode === 'pick' && sel.size && !drag) {
				e.stopPropagation();
				own = true;
				cv.dispatchEvent(
					new PointerEvent('pointercancel', { pointerId: [...F2.keys()][0], pointerType: 'touch' }),
				);
				own = false;
				const l = [...sel];
				two = { d: away(), l, from: l.map(i => L[i]), due: 0, moved: false };
				busy(true);
			} else if (F2.size > 2) end2(false);
		},
		true,
	);
	stage.addEventListener(
		'pointermove',
		e => {
			if (own || !F2.has(e.pointerId)) return;
			F2.set(e.pointerId, [e.clientX, e.clientY]);
			if (!two) return;
			e.stopPropagation();
			if (F2.size !== 2) return;
			const k = away() / two.d;
			if (Math.abs(k - 1) > 0.03) two.moved = true;
			if (two.tie) {
				two.now = lim(two.r * k, 0.4, 2.5);
				two.due ||= requestAnimationFrame(() => {
					if (two) {
						two.due = 0;
						change({ r: two.now });
					}
				});
				return;
			}
			two.from.forEach((s, n) => {
				const w = lim(s.w * k, 0.002, 0.12);
				L[two.l[n]] = { ...s, w, h: (s.h / s.w) * w };
			});
			two.due ||= requestAnimationFrame(() => {
				if (two) two.due = 0;
				paint(false);
			});
		},
		true,
	);
	for (const t of ['pointerup', 'pointercancel'])
		stage.addEventListener(
			t,
			e => {
				if (own || !F2.delete(e.pointerId)) return;
				if (two) {
					e.stopPropagation();
					end2(t === 'pointerup');
				}
			},
			true,
		);
	const V2 = new THREE.Vector3();
	// the end of a drawn line: a sign only, the finger that starts near it goes on with the line
	const END = mk(
		'inset:11px;border-radius:50%;background:var(--ink);box-shadow:0 0 0 3px #101116,0 0 0 6px var(--hot)',
		'End of the drawn lock',
	);
	END.style.pointerEvents = 'none';
	const NS = 'http://www.w3.org/2000/svg';
	const ink = document.createElementNS(NS, 'svg');
	const inkLine = document.createElementNS(NS, 'polyline');
	ink.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
	for (const [k, v] of [
		['fill', 'none'],
		['stroke', 'var(--hot)'],
		['stroke-width', 6],
		['stroke-linecap', 'round'],
		['stroke-linejoin', 'round'],
	])
		inkLine.setAttribute(k, v);
	ink.append(inkLine);
	stage.append(ink);
	const spot = (x, y) => {
		const r = cv.getBoundingClientRect();
		const s = pen.still.at(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
		const A = s?.mesh.geometry.attributes.aRest?.array;
		return A
			? [0, 1, 2].map(
					e => A[s.t[0] * 3 + e] * s.u[0] + A[s.t[1] * 3 + e] * s.u[1] + A[s.t[2] * 3 + e] * s.u[2],
				)
			: null;
	};
	const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
	// one spot after the other, close together
	const ride = (x, y) => {
		const n = Math.max(1, Math.ceil(Math.hypot(x - pen.x, y - pen.y) / 4));
		for (let i = 1; i <= n; i++) {
			const X = pen.x + ((x - pen.x) * i) / n;
			const Y = pen.y + ((y - pen.y) * i) / n;
			const p = spot(X, Y);
			if (!p) continue;
			const l = pen.way[pen.way.length - 1];
			if (l && dist(p, l) > 0.05) {
				if (pen.way.length < 4) {
					pen.way = [];
					pen.pts = [];
				} else continue;
			}
			if (l && dist(p, l) < 0.0015) continue;
			pen.way.push(p);
			const r = stage.getBoundingClientRect();
			pen.pts.push(`${(X - r.left).toFixed(1)},${(Y - r.top).toFixed(1)}`);
		}
		pen.x = x;
		pen.y = y;
		inkLine.setAttribute('points', pen.pts.join(' '));
	};
	const lift = keep => {
		const q = pen;
		pen = null;
		inkLine.setAttribute('points', '');
		lens.off();
		busy(false);
		view.finger = 0;
		if (!keep || q.way.length < 4) return;
		if (q.on && line1) {
			const w = line1.way;
			const z = w[w.length - 1];
			const y = w[Math.max(0, w.length - 14)];
			const ahead = p => [0, 1, 2].reduce((a, e) => a + (p[e] - z[e]) * (z[e] - y[e]), 0);
			const clear = broad * 1.1 + 0.004;
			const on1 = q.way.findIndex(p => dist(p, z) > clear && ahead(p) > 0);
			/* the first place that leads on */ let i = 0;
			if (on1 >= 0 && on1 < q.way.length * 0.7) i = on1;
			else while (i < q.way.length - 1 && dist(q.way[i], z) < clear) i++;
			const was = line1.way;
			if (dist(q.way[i], z) > 0.09) {
				toast('Start at the end point to go on.');
				return;
			}
			line1.way = [...w, ...q.way.slice(i)];
			if (!relay()) line1.way = was;
		} else {
			const was = line1;
			line1 = { way: q.way, of: [], look: S.cfg.hair.c[0] ? { reg: 0, inn: 0 } : {}, text: '' };
			if (!relay()) {
				line1 = was;
				toast('Draw a longer line on the head or the hair.');
			}
		}
	};
	stage.addEventListener(
		'pointerdown',
		e => {
			if (!on || mode !== 'add' || !byHand || e.target !== cv || pen || e.button > 0) return;
			const he = K.hero();
			if (!he) return;
			pen = {
				id: e.pointerId,
				x: e.clientX,
				y: e.clientY,
				way: [],
				pts: [],
				still: new Still(he, K.cam()),
				on: false,
			};
			const a = END.style.display !== 'none' && line1 ? END.getBoundingClientRect() : null;
			pen.on = !!a && Math.hypot(a.left + a.width / 2 - e.clientX, a.top + a.height / 2 - e.clientY) < 34;
			if (!pen.on && !spot(e.clientX, e.clientY)) {
				pen = null;
				return;
			}
			/* beside the figure: it turns as always */ e.stopPropagation();
			e.preventDefault();
			try {
				cv.setPointerCapture(e.pointerId);
			} catch {}
			busy(true);
			view.finger = 1;
			under1(e);
			ride(e.clientX, e.clientY);
		},
		true,
	);
	stage.addEventListener(
		'pointermove',
		e => {
			if (!pen || pen.id !== e.pointerId) return;
			e.stopPropagation();
			under1(e);
			ride(e.clientX, e.clientY);
		},
		true,
	);
	for (const t of ['pointerup', 'pointercancel'])
		stage.addEventListener(
			t,
			e => {
				if (!pen || pen.id !== e.pointerId) return;
				e.stopPropagation();
				lift(t === 'pointerup');
			},
			true,
		);
	tips.name(RING, 'Tie', () => faceBox(K.hero(), K.cam(), stage, THREE));
	H.forEach((b, k) => {
		tips.name(b, ['Root', 'Bend', 'Tip', 'Width'][k], () => faceBox(K.hero(), K.cam(), stage, THREE));
		b.onpointerdown = e => {
			const h = K.hero();
			if (!h || !sel.size) return;
			e.preventDefault();
			b.setPointerCapture(e.pointerId);
			const l = [...sel];
			const at = l.map(i => placesOf(L[i], h, L[i].pair ? side : 1));
			const now = l.map(i => placesOf(L[i], h, L[i].pair ? side : 1, 2, L));
			const z = px(now[0][Math.min(2, k)])[2];
			busy(true);
			drag = {
				k,
				z,
				l,
				at,
				now,
				a0: headAngles(at[0][Math.min(2, k)], h),
				from: l.map(i => L[i]),
				x: e.clientX,
				p0: under(e.clientX, e.clientY, z),
				id: e.pointerId,
				moved: false,
			};
			under1(e);
		};
		b.onpointermove = e => {
			if (!drag || drag.id !== e.pointerId || drag.k !== k) return;
			under1(e);
			const h = K.hero();
			const d = under(e.clientX, e.clientY, drag.z).sub(drag.p0);
			drag.moved = true;
			drag.l.forEach((i, n) => {
				const s = drag.from[n];
				const w = s.pair ? side : 1;
				if (k === 3) {
					const v = lim(s.w * Math.exp((e.clientX - drag.x) / 70), 0.002, 0.12);
					L[i] = { ...s, w: v, h: (s.h / s.w) * v };
				} else if (drag.l.length > 1) {
					const b = headAngles(drag.at[0][k].clone().add(d), h);
					const u = ((b[0] - drag.a0[0] + 540) % 360) - 180;
					L[i] = sweep(s, u * (s.pair ? w : 1), b[1] - drag.a0[1]);
				} else {
					const go = v => {
						L[i] = { ...s, pts: pull(s, k, drag.at[n][k].clone().add(v), h, w, K.cam().position) };
					};
					go(d);
					if (s.ties)
						for (let t = 0, v = d.clone(); t < 3; t++) {
							const e = drag.now[n][k]
								.clone()
								.add(d)
								.sub(placesOf(L[i], h, w, 2, L)[k]);
							if (e.length() < 0.002 || e.length() > 0.5) break;
							go(v.add(e));
						}
				}
			});
			if (!drag.due)
				drag.due = requestAnimationFrame(() => {
					if (drag) drag.due = 0;
					paint(false);
				});
		};
		b.onpointerup = b.onpointercancel = () => {
			if (!drag) return;
			const m = drag.moved;
			if (m) tips.done('hair');
			if (drag.due) cancelAnimationFrame(drag.due);
			drag = null;
			lens.off();
			busy(false);
			if (m) {
				save();
				redraw();
				if (finger && tips.once('hair two')) toast('Two fingers make the lock wider or narrower.', 4200);
			}
		};
	});

	let glass = null;
	function pad() {
		glass?.remove();
		glass = null;
		if (!on || !/^(brush|cut|comb)$/.test(mode)) return;
		glass = el('div', { class: 'strandpad' });
		glass.style.width = stage.clientWidth + 'px';
		glass.style.height = stage.clientHeight + 'px';
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
		for (const [k, v] of [
			['stroke', 'var(--hot)'],
			['stroke-width', 4],
			['stroke-dasharray', '10 7'],
			['stroke-linecap', 'round'],
		])
			ln.setAttribute(k, v);
		svg.append(ln);
		glass.append(svg);
		box.append(glass);
		let a = null;
		const at = e => {
			const r = stage.getBoundingClientRect();
			return [e.clientX - r.left, e.clientY - r.top];
		};
		const brush = e => {
			const hit = cast(e.clientX, e.clientY);
			const q = hit && hitStrand(hit, L, K.hero());
			if (q && !sel.has(q[0])) {
				sel.add(q[0]);
				side = q[1];
				paint();
			}
		};
		let last = null;
		let begin = null;
		let z = 0;
		let touched = new Set();
		let due = 0;
		let only = null;
		const stroke = e => {
			const h = K.hero();
			if (!h) return;
			const hit = cast(e.clientX, e.clientY);
			if (hit) {
				const p = hit.point.clone();
				begin ||= p;
				z = px(p)[2];
				if (last && last.distanceTo(p) < 0.12) {
					const r = comb(L, last, p, h, { only });
					L = r.list;
					for (const i of r.moved) touched.add(i);
				}
				last = p;
			} else if (last) {
				const p = under(e.clientX, e.clientY, z);
				if (last.distanceTo(p) < 0.12) {
					const r = comb(L, last, p, h, { only });
					L = r.list;
					for (const i of r.moved) touched.add(i);
				}
				last = p;
			}
			if (touched.size && !due)
				due = requestAnimationFrame(() => {
					due = 0;
					previewStrands(K.hero(), L, touched);
				});
		};
		glass.onpointerdown = e => {
			glass.setPointerCapture(e.pointerId);
			a = at(e);
			under1(e);
			busy(true);
			if (mode === 'comb') {
				last = begin = null;
				touched = new Set();
				only = sel.size ? new Set(sel) : null;
				stroke(e);
			} else if (mode === 'brush') brush(e);
			else
				(['x1', 'x2'].forEach(k => ln.setAttribute(k, a[0])),
					['y1', 'y2'].forEach(k => ln.setAttribute(k, a[1])));
		};
		glass.onpointermove = e => {
			if (!a) return;
			under1(e);
			if (mode === 'comb') return stroke(e);
			if (mode === 'brush') return brush(e);
			const b = at(e);
			ln.setAttribute('x2', b[0]);
			ln.setAttribute('y2', b[1]);
		};
		glass.onpointerup = e => {
			if (!a) return;
			const b = at(e);
			const c = a;
			a = null;
			lens.off();
			busy(false);
			if (mode === 'comb') {
				if (touched.size) {
					if (begin) L = rise(L, begin, K.hero(), touched);
					save();
					redraw();
				}
				return;
			}
			if (mode === 'brush') {
				mode = 'pick';
				many = true;
				pad();
				redraw();
				return;
			}
			for (const k of ['x1', 'x2', 'y1', 'y2']) ln.setAttribute(k, 0);
			if (Math.hypot(b[0] - c[0], b[1] - c[1]) > 24) snip(c, b);
		};
		glass.onpointercancel = () => {
			a = null;
			lens.off();
			busy(false);
		};
	}
	// everything beyond the line a to b goes, seen the way the person sees it
	function snip(a, b) {
		const h = K.hero();
		const n = 28;
		const cross = (p, q) => {
			const d = (q[0] - p[0]) * (b[1] - a[1]) - (q[1] - p[1]) * (b[0] - a[0]);
			if (Math.abs(d) < 1e-6) return -1;
			const t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / d;
			const u = ((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / d;
			return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
		};
		let done = 0;
		const fresh = [];
		L = L.map((s, i) => {
			if ((sel.size && !sel.has(i)) || s.as === 'tie') return s;
			let t = 1;
			for (const w of s.pair ? [1, -1] : [1]) {
				const l = placesOf(s, h, w, n, L).map(px);
				for (let k = Math.ceil(n * 0.15); k < n; k++) {
					const c = cross(l[k], l[k + 1]);
					if (c >= 0) {
						t = Math.min(t, (k + c) / n);
						break;
					}
				}
			}
			if (t >= 0.995) return s;
			done++;
			fresh.push(i);
			return { ...trim(s, t), ...(s.as === 'lock' && s.w > 0.006 ? ENDS[ends] : {}) };
		});
		if (ends === 'wedge') L = wedges(L, fresh);
		if (!done) {
			toast('The line did not cross any hair.');
			return;
		}
		save();
		redraw();
		toast(done === 1 ? 'One lock cut.' : done + ' locks cut.');
	}
	return {
		openUp,
		start,
		tap,
		handles,
		refresh: () => {
			load();
			if (!L.length && !bare) {
				stop();
				close();
				return;
			}
			redraw();
			later();
		},
		get on() {
			return on;
		},
		stop,
	};
	// [liveliest, stillest] share of its length at which a lock may let go of the head
	function sways(s) {
		return !isClose(s) && (s.g !== 1 || !!s.hold);
	}
	function swingable() {
		for (const i of sel) {
			const s = L[i];
			if (!s || !sways(s)) continue;
			const [a, b] = swingRange(s);
			if (
				(b - a) *
					s.pts.reduce(
						(t, p, k) =>
							k ? t + Math.hypot(p[0] - s.pts[k - 1][0], p[1] - s.pts[k - 1][1], p[2] - s.pts[k - 1][2]) : 0,
						0,
					) >
				0.04
			)
				return true;
		}
		return false;
	}
	function swingRange(s) {
		const Q = s.pts;
		const len = [0];
		for (let i = 1; i < Q.length; i++)
			len[i] = len[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1], Q[i][2] - Q[i - 1][2]);
		const T = len[Q.length - 1] || 1e-6;
		const when = ok => {
			for (let i = 1; i < Q.length; i++)
				for (let k = 1; k <= 8; k++) {
					const q = [0, 1, 2].map(e => Q[i - 1][e] + ((Q[i][e] - Q[i - 1][e]) * k) / 8);
					if (
						ok(
							q,
							[0, 1, 2].map(e => Q[i][e] - Q[i - 1][e]),
						)
					)
						return (len[i - 1] + ((len[i] - len[i - 1]) * k) / 8) / T;
				}
			return 1;
		};
		const off = (q, d) => {
			const r = Math.hypot(...q) || 1;
			return r > 0.112 && (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / r / (Math.hypot(...d) || 1) > 0.55;
		};
		const live = Math.min(
			0.97,
			when((q, d) => q[1] < -0.022 || off(q, d)),
			Math.max(0.5, 1 - 0.025 / T),
		);
		const still =
			Math.min(...Q.map(p => p[1])) > -0.1
				? 1
				: Math.min(
						when(q => q[1] < -0.05),
						1 - 0.11 / T,
					);
		return [live, Math.max(live + 0.01, still)];
	}
	// the first time on this device: one lock at the front is picked and its tip says "Drag me"
	function seek(was, n = 0) {
		if (!on || drag || sel.size || n > 60 || tips.knows('hair')) return;
		const h = K.hero();
		const b = h?.av.bones.J_Bip_C_Head;
		let now = null;
		if (b) {
			K.size();
			b.updateWorldMatrix(true, false);
			const a = px(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
			const c = px(new THREE.Vector3(0, 0.1, 0).applyMatrix4(b.matrixWorld));
			now = [a[0], a[1], c[1] - a[1]];
			if (was && Math.max(...now.map((v, e) => Math.abs(v - was[e]))) < 2) {
				firstTime();
				if (sel.size) return;
			}
		}
		setTimeout(() => seek(now, n + 1), 100);
	}
	function firstTime() {
		if (tips.knows('hair') || !on || mode !== 'pick' || sel.size || !L.length || small) return;
		const he = K.hero();
		const r = stage.getBoundingClientRect();
		const f = he && faceBox(he, K.cam(), stage, THREE);
		if (!f) return;
		let best = -1;
		let top = -1e9;
		L.forEach((s, i) => {
			if (isClose(s) || s.g === 0) return;
			const P = placesOf(s, he, 1, 2, L);
			const p = px(P[2]);
			const q = px(P[0]);
			const x = p[0] + r.left;
			const y = p[1] + r.top;
			if (
				p[0] < 34 ||
				p[0] > stage.clientWidth - 34 ||
				p[1] < 70 ||
				p[1] > stage.clientHeight * 0.5 ||
				P[2].distanceTo(K.cam().position) > P[0].distanceTo(K.cam().position) + 0.02
			)
				return;
			const out = Math.max(f[0] - x, x - f[2], f[1] - y, y - f[3]);
			const len = Math.hypot(p[0] - q[0], p[1] - q[1]);
			const m = px(P[1]);
			const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
			const by = gap(q, m) > 42 && gap(m, p) > 42 ? m : p;
			const bar = [
				by[0] + (by[0] + 84 < stage.clientWidth && gap([by[0] + 42, by[1]], q) >= 40 ? 42 : -42),
				by[1],
			];
			const on = [q, by, p, bar].filter(
				([a, b]) =>
					a + r.left > f[0] - 14 && a + r.left < f[2] + 14 && b + r.top > f[1] - 14 && b + r.top < f[3] + 14,
			).length;
			const v = Math.min(out, 60) * 1.4 + Math.min(len, 110) * 0.3 + (s.g === 1 ? 14 : 0) - on * 200;
			if (v > top) {
				top = v;
				best = i;
			}
		});
		if (best < 0) return;
		sel = new Set([best]);
		side = 1;
		paint();
		redraw();
		tips.drag(
			'hair',
			() => H[2],
			() => faceBox(K.hero(), K.cam(), stage, THREE),
		);
	}
	function stop() {
		const was = on;
		tips.stop();
		ring = 0;
		rd = null;
		line1 = null;
		if (pen) {
			pen = null;
			inkLine.setAttribute('points', '');
			view.finger = 0;
		}
		END.style.display = 'none';
		if (was) {
			sel = new Set();
			show();
		}
		F2.clear();
		two = null;
		bare = false;
		if (on) K.calm?.(false);
		on = playing = small = false;
		lens.off();
		workPose.off('hair');
		if (was) room.off('hair');
		mode = 'pick';
		pad();
		for (const b of H) b.style.display = 'none';
	}
}
