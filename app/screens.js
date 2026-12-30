// Screens that take the panel's place: the start, finding things, and placing single hair locks. The character stays in view above them
import * as THREE from 'three';
import { SLOTS, FRAMES, KINDS, BLANK, of, clone } from './catalog.js';
import { looks } from './looks.js';
import { search, everything, IDEAS, FEAT, homeOf } from './find.js';
import { LOCK, MAXLOCKS, pick, hitLock, lockEnds, previewLocks } from '../z/hair.js';
import { markPic } from './facepages.js';
import { irisDraw } from './config.js';
import { icon } from './icons.js';
import { cut, cutOn } from './haircuts.js';
import { strandPage } from './strandpage.js';
import { shapeFace } from './shapeface.js';
import { shapePage } from './shapepage.js';
import { makeRoom } from './room.js';
import { workPose } from './workpose.js';

export function screens(K, PN) {
	const { el, $, S, root, edit, commit, show, toast, press, view } = K;
	const box = $('sheet');
	let now = null;
	const h3 = t => el('h3', { textContent: t });
	const note = t => el('p', { class: 'note', textContent: t });
	const page = (...k) => el('div', { class: 'page' }, ...k.filter(Boolean));
	const ib = (k, t, fn, cls = '') => {
		const b = el('button', { class: cls, onclick: fn });
		b.innerHTML = icon(k);
		b.append(el('span', { textContent: t }));
		return b;
	};
	function go(name, parts = []) {
		if (name !== 'locks') {
			ST?.stop();
			SF?.stop();
		}
		if (name !== 'shape') SH?.stop();
		now = name;
		root.dataset.view = name || 'edit';
		$('panel').hidden = !!name;
		box.hidden = !name;
		$('pop').hidden = true;
		box.replaceChildren(...parts);
		$('handles').hidden = name !== 'locks' && name !== 'shape';
		K.size();
	}
	const close = () => {
		go(null);
		PN.draw(true);
	};

	// start Everything picked here is only tried on
	function start(first) {
		const old = first ? null : { cfg: clone(S.cfg), id: S.id };
		let kind = !first && S.cfg.kind === 'petit' ? 'petit' : 'hoyo';
		let on = first ? looks('hoyo')[0].label : '';
		view.zone = 'full';
		view.gz = 1;
		view.py = 0;
		S.named = '';
		const body = el('div', { class: 'sbody' });
		const done = el('button', {
			id: 'begin',
			class: 'hot big',
			textContent: 'Start editing',
			onclick: () => {
				K.begin(S.cfg);
				go(null);
				S.tab = 'body';
				S.panel = {};
				PN.tabsFor();
				PN.draw();
			},
		});
		const back = () => {
			K.preview(old.cfg, old.id);
			close();
		};
		const wear = (label, cfg) => {
			on = label;
			K.preview(S.named ? { ...cfg, name: S.named } : cfg);
			done.disabled = false;
			fill();
		};
		const fill = () => {
			const y = body.scrollTop;
			const L = looks(kind);
			const types = el(
				'div',
				{ class: 'types' },
				KINDS.map(([k, t]) => {
					const b = el(
						'button',
						{
							onclick: () => {
								if (kind === k) return;
								kind = k;
								const q = looks(k)[0];
								wear(q.label, q.cfg);
							},
						},
						PN.pic('kind.' + k) || PN.svg('body'),
						el(
							'span',
							{},
							el('b', { textContent: t }),
							el('small', { textContent: k === 'petit' ? 'Small body, big head' : 'Tall, long legs' }),
						),
					);
					b.setAttribute('aria-pressed', kind === k);
					return b;
				}),
			);
			const other = el(
				'div',
				{ class: 'row three' },
				ib('random', 'Random', () => wear('Random', K.surprise(kind))),
				ib('blank', 'Blank', () => wear('Blank', { ...clone(BLANK), kind, name: 'New character' })),
				ib('paste', 'Use a code', () => {
					if (old) back();
					else {
						K.begin(S.cfg);
						go(null);
						PN.draw();
					}
					$('menu').click();
					setTimeout(() => $('codein').focus(), 60);
				}),
			);
			press(other, b => b.textContent === on);
			other.children[1].id = 'blank';
			body.replaceChildren(
				page(
					types,
					h3('Start from a look'),
					el(
						'div',
						{ class: 'tiles looks' },
						L.map(q =>
							PN.tile(
								q.label,
								q.label,
								on === q.label,
								() => wear(q.label, q.cfg),
								PN.pic(q.label, 'looks') || PN.svg(kind === 'petit' ? 'animal' : 'body'),
							),
						),
					),
					h3('Or'),
					other,
				),
			);
			body.scrollTop = y;
		};
		done.disabled = !first;
		fill();
		K.sheet = () => {
			if (now === 'start') fill();
		};
		go('start', [
			el(
				'div',
				{ class: 'shead' },
				el('h2', { textContent: first ? 'Make a character' : 'New character' }),
				old && el('button', { textContent: 'Back', onclick: back }),
			),
			body,
			el('div', { class: 'sfoot' }, done),
		]);
	}

	// finding things
	const eye = e => {
		const c = el('canvas', { width: 144, height: 144, class: 'pic' });
		const g = c.getContext('2d');
		g.fillStyle = '#f7f4f8';
		g.fillRect(0, 0, 144, 144);
		irisDraw(e, g, 100, 90, 312, 332, 7, 0, 130, 138);
		return c;
	};
	const HX = ['hx1', 'hx2', 'hx3'];
	function find() {
		let last = null;
		let q = '';
		const input = el('input', {
			type: 'text',
			placeholder: 'Wings, boots, braids',
			autocomplete: 'off',
			spellcheck: false,
			'aria-label': 'Search everything',
			oninput: () => {
				q = input.value;
				fill();
				body.scrollTop = 0;
			},
			onkeydown: e => {
				if (e.key === 'Enter') input.blur();
				if (e.key === 'Escape') close();
			},
		});
		const body = el('div', { class: 'sbody' });
		const foot = el('div', { class: 'sfoot' });
		const slotFor = e =>
			e.slot === 'hx1'
				? HX.find(i => S.cfg[i].s === e.k) || HX.find(i => S.cfg[i].s === 'none') || 'hx1'
				: e.slot;
		const on = e => {
			const c = S.cfg;
			if (e.open) return false;
			if (e.mat) return c[e.slot].s === e.k && c[e.slot].o.mat === e.mat;
			if (e.slot) return HX.includes(e.slot) ? HX.some(i => c[i].s === e.k) : c[e.slot].s === e.k;
			const [t, v] = e.set;
			return t === 'species'
				? c.species === v
				: t === 'persona'
					? c.persona === v
					: t === 'scene'
						? c.scene === v
						: t === 'mark'
							? c.marks.on.includes(v)
							: t === 'pupil'
								? c.eyes.pupil === v
								: t === 'cut'
									? cutOn(c, v)
									: t === 'feat'
										? c.feat?.[v.split('.')[0]] === v.split('.')[1]
										: JSON.stringify(c.shape) === JSON.stringify(FRAMES.find(f => f[0] === v)[1]);
		};
		const SET = {
			species: (c, v) => {
				K.animal(c, v);
			},
			frame: (c, v) => {
				c.shape = { ...FRAMES.find(f => f[0] === v)[1] };
			},
			persona: (c, v) => {
				c.persona = v;
			},
			scene: (c, v) => {
				c.scene = v;
			},
			mark: (c, v) => {
				c.marks.on = c.marks.on.includes(v) ? c.marks.on.filter(m => m !== v) : [...c.marks.on, v].slice(-12);
			},
			pupil: (c, v) => {
				c.eyes.pupil = v;
			},
			cut: (c, v) => {
				S.hairAuto = null;
				cut(c, v);
			},
			feat: (c, v) => {
				const [g, k] = v.split('.');
				c.feat[g] = c.feat[g] === k ? '' : k;
				if (c.hide && g in c.hide) c.hide[g] = 0;
				if (g === 'brows' || g === 'lashes') c[g] = 1;
			},
		};
		const PAGE = {
			species: ['body', 'species'],
			frame: ['body', 'shape'],
			persona: ['vibe', 'persona'],
			scene: ['vibe', 'scene'],
			mark: ['face', 'marks'],
			pupil: ['face', 'eyes'],
			cut: ['hair', 'cuts'],
		};
		const wear = e => {
			if (e.open) {
				e.open.ready?.(S);
				go(null);
				PN.open(...e.open.page);
				return;
			}
			if (e.slot) {
				const id = slotFor(e);
				PN.choose(
					of(id),
					S.cfg[id].s === e.k && !(e.mat && S.cfg[id].o.mat !== e.mat) ? 'none' : e.k,
					e.mat &&
						(c => {
							c.o.mat = e.mat;
						}),
				);
				view.zone = /^(hair|head)$/.test(homeOf(id)?.[0]) || /^(ears|horns)$/.test(id) ? 'head' : 'full';
				last = { ...e, slot: id };
			} else {
				edit(c => SET[e.set[0]](c, e.set[1]), e.set[0] === 'scene' ? 'look' : 'build');
				view.zone = /^(mark|pupil|feat)$/.test(e.set[0]) ? 'face' : e.set[0] === 'cut' ? 'head' : 'full';
				last = e;
			}
			mark();
			bar();
		};
		const picOf = e =>
			e.open
				? PN.svg(e.open.page[0] === 'face' ? 'palette' : 'body')
				: e.pic
					? PN.pic(e.pic) || PN.svg(homeOf(e.slot)?.[0] || 'body')
					: e.set[0] === 'mark'
						? markPic(e.set[1], el, S.cfg.skin.c[0])
						: e.set[0] === 'pupil'
							? eye({ ...S.cfg.eyes, pupil: e.set[1] })
							: PN.svg('scene');
		const tiles = l =>
			el(
				'div',
				{ class: 'tiles' },
				l.map(e => PN.tile(e, e.label, on(e), () => wear(e), picOf(e), e.where)),
			);
		const mark = () => {
			for (const t of body.querySelectorAll('.tile'))
				if (t._k?.label) t.setAttribute('aria-pressed', on(t._k));
		};
		const bar = () => {
			foot.hidden = !last || !on(last);
			if (!foot.hidden)
				foot.replaceChildren(
					ib(
						'tune',
						'Colours and options for ' + last.label.toLowerCase(),
						() => {
							go(null);
							if (last.slot) PN.openSlot(last.slot);
							else if (last.set[0] === 'feat')
								PN.open('face', FEAT[last.set[1].split('.')[0]]?.[2] || 'faceshape');
							else PN.open(...PAGE[last.set[0]]);
						},
						'wideb',
					),
				);
		};
		const ideas = () =>
			el(
				'div',
				{ class: 'chips' },
				IDEAS.map(t =>
					el('button', {
						textContent: t,
						onclick: () => {
							input.value = q = t;
							fill();
							body.scrollTop = 0;
						},
					}),
				),
			);
		const fill = () => {
			if (q.trim()) {
				const beast = S.cfg.headform.s !== 'none';
				const l = search(q)
					.filter(
						e =>
							!(beast && e.set?.[0] === 'feat' && /^(shape|brows|nose|ears|cheeks|beard)\./.test(e.set[1])),
					)
					.sort((a, b) =>
						beast ? 0 : (homeOf(a.slot)?.[1].id === 'snout') - (homeOf(b.slot)?.[1].id === 'snout'),
					)
					.slice(0, 60);
				body.replaceChildren(
					l.length
						? tiles(l)
						: page(note('Nothing matches "' + q.trim() + '". Try a shorter word, or one of these.'), ideas()),
				);
				return;
			}
			const m = new Map(
				everything()
					.filter(e => e.slot)
					.map(e => [e.pic, e]),
			);
			const wearing = SLOTS.filter(s => S.cfg[s.id].s !== 'none')
				.map(s => {
					const e = m.get((s.pics || s.id) + '.' + S.cfg[s.id].s);
					return e && { ...e, slot: s.id };
				})
				.filter(Boolean);
			const favs = [...PN.fav].map(k => m.get(k)).filter(Boolean);
			const late = Object.entries(PN.seen)
				.sort((a, b) => b[1] - a[1])
				.map(r => m.get(r[0].replace(/^hx\d/, 'hx')))
				.filter(Boolean)
				.slice(0, 12);
			body.replaceChildren(
				page(
					ideas(),
					h3('Wearing now'),
					wearing.length
						? el(
								'div',
								{ class: 'tiles' },
								wearing.map(e =>
									PN.tile(
										0,
										e.label,
										false,
										() => {
											go(null);
											PN.openSlot(e.slot);
										},
										picOf(e),
										e.where,
									),
								),
							)
						: note('Nothing yet.'),
					h3('Favourites'),
					favs.length ? tiles(favs) : note('Tap the heart on anything you like and it shows up here.'),
					...(late.length ? [h3('Used lately'), tiles(late)] : []),
				),
			);
		};
		foot.hidden = true;
		fill();
		go('find', [
			el(
				'div',
				{ class: 'shead' },
				el('label', { class: 'search' }, PN.svg('find'), input),
				el('button', { class: 'hot', textContent: 'Done', onclick: close }),
			),
			body,
			foot,
		]);
		if (S.aside?.length) show();
		if (matchMedia('(pointer:fine)').matches) input.focus();
	}

	// single hair locks
	const ray = new THREE.Raycaster();
	const V = new THREE.Vector3();
	const FRESH = Object.fromEntries(Object.entries(LOCK).map(([k, q]) => [k, q[2]]));
	const clip = (v, [a, b]) => Math.min(b, Math.max(a, v));
	let sel = -1;
	let redraw = () => {};
	const L = () => S.cfg.locks;
	const cast = (x, y) => {
		const h = K.hero();
		const r = $('stage').getBoundingClientRect();
		for (const m of h.meshes) m.boundingSphere = null;
		ray.setFromCamera(
			new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2),
			K.cam(),
		);
		return ray.intersectObjects(
			h.meshes.filter(
				m => m.visible && m.renderOrder !== 9 && /^(body|mane|hair|headfur|headform)$/.test(m.userData.key),
			),
			false,
		)[0];
	};
	const preview = () => {
		if (!previewLocks(K.hero(), L())) show();
	};
	const keep = () => {
		show();
		commit();
	};
	const full = () => toast('That is all ' + MAXLOCKS + ' locks. Delete one to add another.');
	const SF = shapeFace(K, PN, { el, ib, note, page, h3, go, close: () => close() });
	const ST = strandPage(K, PN, { el, ib, note, page, h3, cast, go, close: () => close() });
	const SH = shapePage(K, PN, {
		el,
		ib,
		note,
		page,
		h3,
		go,
		close: () => close(),
		room: (K.room ||= makeRoom({ view, size: () => K.size() })),
		pose: workPose,
	});
	function tap(x, y) {
		if (SF.on) return SF.tap(x, y);
		if (ST.on) return ST.tap(x, y);
		const hit = K.hero() && cast(x, y);
		if (!hit) return;
		const i = hitLock(hit, L(), K.hero());
		if (i >= 0) {
			sel = i;
			redraw();
			return;
		}
		if (L().length >= MAXLOCKS) return full();
		const p = pick(hit, K.hero());
		if (!p || p.el < LOCK.el[0]) return;
		edit(c => {
			c.locks = [...c.locks, { ...FRESH, c: 0, ...(L()[sel] || {}), az: p.az, el: p.el }];
		});
		sel = L().length - 1;
		redraw();
	}
	function locks() {
		if (S.cfg.strands) return ST.start();
		view.zone = 'head';
		view.gz = 1;
		view.py = 0;
		sel = L().length ? 0 : -1;
		const body = el('div', { class: 'sbody' });
		const count = el('span', { class: 'count' });
		const one = () => L()[sel];
		const put = o => {
			L()[sel] = { ...one(), ...o };
			keep();
		};
		const col = i => (typeof i === 'string' ? i : S.cfg.hair.c[i] || S.cfg.hair.c[0]);
		const NAME = {
			len: 'Length',
			w: 'Width',
			thick: 'Thickness',
			curl: 'Curl',
			bend: 'Lean',
			lift: 'Stand out',
			twist: 'Twist',
			taper: 'Pointed end',
			sway: 'Swing',
		};
		const row = (t, list, on, fn) => [h3(t), PN.chips(list, on, fn)];
		const slider = k => {
			const [a, b] = LOCK[k];
			const i = el('input', {
				type: 'range',
				min: a,
				max: b,
				step: (b - a) / 100,
				value: one()[k],
				'aria-label': NAME[k],
				oninput: () => {
					L()[sel] = { ...one(), [k]: +i.value };
					f();
					preview();
				},
				onchange: keep,
			});
			const f = () => i.style.setProperty('--f', ((i.value - a) / (b - a)) * 100 + '%');
			f();
			return el('div', { class: 'sl two' }, el('span', { textContent: NAME[k] }), i);
		};
		redraw = () => {
			const q = one();
			const y = body.scrollTop;
			count.textContent = L().length ? L().length + ' of ' + MAXLOCKS : '';
			const nums = el(
				'div',
				{ class: 'nums' },
				L().map((l, i) => {
					const b = el('button', {
						textContent: i + 1,
						'aria-label': 'Lock ' + (i + 1),
						onclick: () => {
							sel = i;
							const g = ((-l.az * Math.PI) / 180) * 0.8;
							view.gy = g + Math.round((view.yaw - g) / 6.28319) * 6.28319;
							redraw();
						},
					});
					b.setAttribute('aria-pressed', i === sel);
					return b;
				}),
			);
			const bald = ['fringe', 'sidelocks', 'backhair', 'hx1', 'hx2', 'hx3'].every(k => S.cfg[k].s === 'none');
			const up = ib(
				'grid',
				bald ? 'Build hair from nothing' : 'Open up this hairstyle',
				() => ST.openUp(),
				'wideb',
			);
			if (!q) {
				body.replaceChildren(
					page(
						note(
							bald
								? 'Plant locks one by one or several at once.'
								: 'Open the hairstyle to change it lock by lock. Or tap the head to add a lock to it.',
						),
						up,
					),
				);
				return;
			}
			const colour = el(
				'div',
				{ class: 'lockc' },
				[
					[0, 'Hair'],
					[1, 'Tips'],
					[2, 'Streak'],
				].map(([i, t]) => {
					const b = el(
						'button',
						{
							class: 'dot',
							onclick: () => {
								put({ c: i });
								redraw();
							},
						},
						el('i', { style: 'background:' + col(i) }),
						el('span', { textContent: t }),
					);
					b.setAttribute('aria-pressed', q.c === i);
					return b;
				}),
				(() => {
					const i = el('input', {
						type: 'color',
						value: col(q.c),
						'aria-label': 'Any colour',
						oninput: () => {
							L()[sel] = { ...one(), c: i.value };
							preview();
						},
						onchange: () => {
							keep();
							redraw();
						},
					});
					return el('label', { class: 'sw' }, 'Any colour', i);
				})(),
			);
			const both = ib('flip', 'Both sides', () => {
				put({ pair: one().pair ? 0 : 1 });
				redraw();
			});
			both.setAttribute('aria-pressed', !!q.pair);
			body.replaceChildren(
				page(
					note(
						'Tap the head to add another. Drag the round handle to move this one, the square one to shape it.',
					),
					nums,
					el(
						'div',
						{ class: 'row three' },
						ib('plus', 'Copy', () => {
							if (L().length >= MAXLOCKS) return full();
							edit(c => {
								c.locks = [...c.locks, { ...one(), az: ((one().az + 14 + 180) % 360) - 180 }];
							});
							sel = L().length - 1;
							redraw();
						}),
						both,
						ib('bin', 'Delete', () => {
							edit(c => {
								c.locks = c.locks.filter((_, i) => i !== sel);
							});
							sel = Math.min(sel, L().length - 1);
							redraw();
						}),
					),
					...row(
						'Kind',
						[
							['lock', 'Lock'],
							['curl', 'Ringlet'],
							['plait', 'Plait'],
						],
						k => (one().as || 'lock') === k,
						k => put({ as: k }),
					),
					...row(
						'Length',
						[
							[0.08, 'Short'],
							[0.18, 'Normal'],
							[0.35, 'Long'],
							[0.6, 'Very long'],
						],
						v => Math.abs(one().len - v) < 0.02,
						v => put({ len: v }),
					),
					...row(
						'Tip',
						[
							[-0.6, 'Curls in'],
							[0, 'Straight'],
							[0.6, 'Curls out'],
						],
						v => Math.abs(one().curl - v) < 0.1,
						v => put({ curl: v }),
					),
					h3('Colour'),
					colour,
					PN.fine(Object.keys(NAME).map(slider)),
				),
			);
			body.scrollTop = y;
		};
		redraw();
		go('locks', [
			el(
				'div',
				{ class: 'shead' },
				el('h2', { textContent: 'Own locks' }),
				count,
				el('button', { class: 'hot', textContent: 'Done', onclick: close }),
			),
			body,
		]);
	}
	// Handles over the picked lock: a round one at the root, a square one at the tip
	const hr = $('hroot');
	const ht = $('htip');
	let drag = null;
	function handles() {
		if (SF.on) return SF.handles();
		if (SH.on) return SH.handles();
		if (ST.on) return ST.handles();
		if (now !== 'locks' || !K.hero()) return;
		const e = sel >= 0 && L()[sel] && lockEnds(L(), sel, K.hero());
		hr.hidden = ht.hidden = !e;
		if (!e) return;
		const w = $('stage').clientWidth;
		const h = $('stage').clientHeight;
		for (const [b, p] of [
			[hr, e.root],
			[ht, e.tip],
		]) {
			V.set(...p).project(K.cam());
			b.style.translate = `${(((V.x + 1) / 2) * w).toFixed(1)}px ${(((1 - V.y) / 2) * h).toFixed(1)}px`;
		}
	}
	for (const [b, t] of [
		[hr, 'root'],
		[ht, 'tip'],
	]) {
		b.onpointerdown = e => {
			b.setPointerCapture(e.pointerId);
			drag = { t, x: e.clientX, y: e.clientY, q: { ...L()[sel] } };
		};
		b.onpointermove = e => {
			if (drag?.t !== t) return;
			if (t === 'root') {
				const hit = cast(e.clientX, e.clientY);
				const p = hit && pick(hit, K.hero());
				if (p) L()[sel] = { ...L()[sel], az: p.az, el: clip(p.el, LOCK.el) };
			} else {
				const px = (2 * Math.tan((K.cam().fov * Math.PI) / 360) * view.d) / $('stage').clientHeight;
				const side = Math.cos((drag.q.az * Math.PI) / 180 + view.yaw) >= 0 ? 1 : -1;
				L()[sel] = {
					...L()[sel],
					len: clip(drag.q.len + (e.clientY - drag.y) * px, LOCK.len),
					bend: clip(drag.q.bend + (e.clientX - drag.x) * px * 6 * side, LOCK.bend),
				};
			}
			preview();
		};
		b.onpointerup = b.onpointercancel = () => {
			if (drag) {
				drag = null;
				keep();
				redraw();
			}
		};
	}
	return {
		start,
		find,
		shapeFace: g => {
			ST.stop();
			SF.start(g);
		},
		shapingFace: SF,
		locks,
		shape: s => SH.start(s),
		close,
		tap,
		handles,
		refresh() {
			if (SF.on) return SF.refresh();
			if (ST.on) return ST.refresh();
			if (now === 'locks') {
				sel = Math.min(sel, L().length - 1);
				redraw();
			}
		},
		get now() {
			return now;
		},
	};
}
