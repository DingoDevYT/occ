// The dressing-room panel: named tabs, a strip of the parts in a tab, pictures to pick from, and one bar for colours, options and drawing
import {
	HANDS,
	SLOTS,
	SIDED,
	FACESIDED,
	SHAPE,
	FACE,
	FRAMES,
	BODIES,
	FIRSTHAIR,
	FANGS,
	SCENES,
	PALETTE,
	SKINS,
	KINDS,
	X,
	petit,
	madeNow,
} from './catalog.js';
import { canPull } from './shapepage.js';
import { makeCovered } from './covered.js';
import { irisDraw, bodyLook, prepare } from './config.js';
import { PERSONA } from '../z/life.js';
import { MARKS } from '../z/face.js';
import { EYENUM, eyeNumbers } from '../z/features.js';
import { groups, markPic } from './facepages.js';
import { skinPages, REPLACED } from './skinpages.js';
import { TABS, PART, pagesOf, homeOf, tagsOf } from './find.js';
import { SETS, SUITS, spread, shades } from './looks.js';
import { BODYROWS, bodyPic, stepsOf, fitPic, facePic, headPic, beardPic } from './drawn.js';
import { READYFACES, faceOn, putFace, firstFace } from './readyfaces.js';
import { icon } from './icons.js';
import { mix, tone, light } from './colour.js';
import { shown, optKey, wearing, crops, picKey } from './pictures.js';
import { CUTS, cut, cutOn, cutTags } from './haircuts.js';
import { magicSheet, magicStyle } from './magictab.js';
import { isPair, worn as wornBy, handle, alike, stands } from '../z/sides.js';
// The fabric a newly picked piece starts with, where the piece says so itself
const START_MAT = {
	top: { sweater: 'knit', turtle: 'knit' },
	outer: { cardigan: 'knit', denim: 'denim', puffer: 'quilt', puffvest: 'quilt', kimono: 'satin' },
};

export const read = (k, d) => {
	try {
		return JSON.parse(localStorage.getItem(k)) ?? d;
	} catch {
		return d;
	}
};
export const write = (k, v) => {
	try {
		localStorage.setItem(k, JSON.stringify(v));
	} catch {}
};
const slotBy = id => SLOTS.find(s => s.id === id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Short names under the colour dots; the full name shows once a dot is open
const SHORT = {
	'Second sleeve': 'Sleeve 2',
	'Streak or ties': 'Streak',
	Underneath: 'Under',
	'Mouth inside': 'Mouth',
	'Second fur': 'Fur 2',
	'Tip or belly': 'Tip',
	'Glow or lens': 'Glow',
	'Dark parts': 'Dark',
	'Hoof or bird foot': 'Hoof',
	'Eye whites': 'Whites',
	'Other eye': 'Eye 2',
	'Other glow': 'Glow 2',
	'Own colour': 'Own',
};
const PRINT = ['g', 'w', 'gs', 'gz', 'gy'];
const FABRIC = ['pat', 'ps', 'fade', 'mat', 'see', 'fold', 'seams'];
const lots = (o, st) => (o.only ? o.l.filter(([k]) => !o.only[k] || o.only[k].includes(st)) : o.l);
const groupOf = o => (PRINT.includes(o.k) ? 'Print' : FABRIC.includes(o.k) ? 'Fabric' : 'Fit');

export function panel(K) {
	const { el, $, S, edit, commit, tint, show, toast, press, view } = K;
	S.sub ||= {};
	S.fine = read('oc-fine', false);
	let side = {};
	const sideOf = id => {
		const s = slotBy(id);
		const c = S.cfg[id];
		return isPair(s, c.s) ? (side[id] ?? stands(c)) : '';
	};
	const at = (c, id) => handle(c, id, cur?.slot?.id === id ? sideOf(id) : '');
	const worn = () => SLOTS.filter(s => at(S.cfg, s.id).s !== 'none');

	// pictures
	const sheets = {};
	const load = (n, more) =>
		fetch(`assets/${n}.json`)
			.then(r => (r.ok ? r.json() : null))
			.catch(() => null)
			.then(j => {
				if (j) {
					sheets[n] = j;
					if (n === 'thumbs') draw(true);
					K.sheet?.(n);
				} else if (more) setTimeout(load, 5000, n, more - 1);
			})
			.catch(() => {});
	for (const n of ['thumbs', 'looks']) load(n, 4); // a bad connection gets a few more tries
	// One picture out of a sheet
	const pic = (key, from = 'thumbs') => {
		const q = sheets[from];
		const all = q?.at[key];
		if (all === undefined) return null;
		const per = q.per || q.n;
		const f = Math.floor(all / per);
		const i = all % per;
		const n = q.cols;
		const rows = Math.ceil(Math.min(per, q.n - f * per) / n);
		return el('i', {
			class: 'pic' + (from === 'looks' ? ' tall' : ''),
			style: `background-image:url(assets/${from}${q.per ? f : ''}.webp);background-size:${n * 100}% ${rows * 100}%;background-position:${((i % n) / (n - 1)) * 100}% ${rows > 1 ? (Math.floor(i / n) / (rows - 1)) * 100 : 0}%`,
		});
	};
	const pictured = (s, o) => shown(s, o) && !sheets.thumbs?.words?.includes(s.id + '-' + o.k); // the sheet lists options whose pictures all look alike
	const svg = (k, cls = 'ico') => {
		const q = el('i', { class: 'pic ' + cls });
		q.innerHTML = icon(k);
		return q;
	};
	const none = () => svg('none', 'none');
	const eyePic = e => {
		const c = el('canvas', { width: 144, height: 144, class: 'pic' });
		const g = c.getContext('2d');
		g.fillStyle = '#f7f4f8';
		g.fillRect(0, 0, 144, 144);
		irisDraw(e, g, 100, 90, 312, 332, 7, 0, 130, 138);
		return c;
	};
	// The picture of one style
	const thumb = (id, k) => {
		const s = slotBy(id);
		return (
			pic(picKey(s, k)) ||
			(sheets.thumbs
				? K.live(
						id + '.' + k,
						c => {
							c[id].s = k;
							const g = s.sug?.(k, c);
							if (g) c[id].c = [...g];
						},
						s.zoom || 'full',
						s.rear,
						id,
					)
				: svg(S.tab))
		);
	};
	const GHOST = {
		fringe: 'fringe.choppy',
		hx1: 'hx.ponyhigh',
		horns: 'horns.curved',
		wings: 'wings.feather',
		headform: 'headform.wolf',
		coat: 'coat.leopard',
		back: 'back.backpack',
		hat: 'hat.cap',
		neck: 'neck.ruff',
		cape: 'cape.capelet',
		wrist: 'wrist.watch',
		folk: 'folk.feather',
		work: 'work.vest',
		floating: 'floating.ring',
		mecharm: 'mecharm.heavy',
		outer: 'outer.denim',
		belt: 'belt.pouches',
		muzzle: 'beak.toucan',
		cheekfur: 'mane.lionmane',
		furmark1: 'furmark1.bars',
	};
	const ghost = p => {
		const s = slotBy(p.slots[0]);
		const q =
			pic(GHOST[s.id] || (s.pics || s.id) + '.' + Object.keys(s.styles)[1]) ||
			thumb(s.id, Object.keys(s.styles)[1]);
		q.classList.add('ghost');
		return q;
	};
	const tile = (k, label, on, fn, p, small) => {
		const b = el(
			'button',
			{ class: 'tile' + (p ? '' : ' plain'), 'aria-pressed': on, onclick: fn },
			p,
			el('span', { textContent: label }),
			small && el('small', { textContent: small }),
		);
		b._k = k;
		return b;
	};

	// small controls
	let sync = [];
	const synced = () => {
		for (const f of sync) f();
	};
	const range = (label, get, set, zero = 0, lo = -1, how = show, hi = 1) => {
		const FAR = hi > 2 ? 0.22 : 0.4;
		const UNDER = 0.25;
		const end = 1 + (hi - 1) * FAR;
		const low = lo < -1 ? -1 + (lo + 1) * UNDER : lo;
		const val = () =>
			+i.value > 1
				? +(1 + (i.value - 1) / FAR).toFixed(2)
				: +i.value < -1
					? +(-1 + (+i.value + 1) / UNDER).toFixed(2)
					: +i.value;
		const put = v => {
			i.value = v > 1 ? 1 + (v - 1) * FAR : v < -1 ? -1 + (v + 1) * UNDER : v;
		};
		const i = el('input', {
			type: 'range',
			min: low,
			max: end,
			step: 0.02,
			value: 0,
			'aria-label': label,
			oninput: () => {
				if (+i.value > 1 && +i.value < 1.06) i.value = 1;
				if (+i.value < -1 && +i.value > -1.06) i.value = -1;
				set(val());
				how();
				fill();
			},
			onchange: () => {
				commit();
				synced();
			},
		});
		const fill = () => {
			i.style.setProperty('--f', ((+i.value - low) / (end - low)) * 100 + '%');
			r.classList.toggle('off', Math.abs(val() - zero) > 0.011);
		};
		const r = el(
			'div',
			{ class: 'sl' },
			el('span', { textContent: label }),
			i,
			el('button', {
				textContent: 'Reset',
				'aria-label': 'Reset ' + label.toLowerCase(),
				onclick: () => {
					put(zero);
					set(zero);
					how();
					fill();
					commit();
					synced();
				},
			}),
		);
		if (hi > 1) {
			i.classList.add('far');
			i.style.setProperty('--m', (1 - low) / (end - low));
		}
		if (lo < -1) {
			i.classList.add('low');
			i.style.setProperty('--n', (-1 - low) / (end - low));
		}
		put(get());
		fill();
		sync.push(() => {
			if (Math.abs(val() - get()) > 0.011) {
				put(get());
				fill();
			}
		});
		return r;
	};
	const chips = (list, on, fn) => {
		const g = el('div', { class: 'chips' });
		const m = () => press(g, b => on(b._k));
		for (const [k, t] of list) {
			const b = el('button', {
				textContent: t,
				onclick: () => {
					fn(k);
					synced();
					m();
				},
			});
			b._k = k;
			g.append(b);
		}
		m();
		sync.push(m);
		return g;
	};
	const h3 = t => el('h3', { textContent: t });
	const note = t => el('p', { class: 'note', textContent: t });
	const page = (...k) => el('div', { class: 'page' }, ...k.filter(Boolean));
	const tiles = (...k) => el('div', { class: 'tiles' }, ...k);
	// A set of pictures where one is picked. list: [[key, label, picture]]
	const choices = (list, on, fn, cls = '') => {
		const g = el(
			'div',
			{ class: 'tiles ' + cls },
			list.map(([k, t, p]) =>
				tile(
					k,
					t,
					on(k),
					() => {
						fn(k);
						synced();
					},
					p,
				),
			),
		);
		sync.push(() => press(g, b => on(b._k)));
		return g;
	};

	const fine = (rows, open) => {
		if (!rows.length) return null;
		const box = el('div', { class: 'sls' }, rows);
		const b = el('button', {
			class: 'fine',
			onclick: () => {
				S.fine = !!box.hidden;
				write('oc-fine', S.fine);
				set(S.fine);
				if (S.fine) b.scrollIntoView({ block: 'start' });
			},
		});
		const set = v => {
			box.hidden = !v;
			b.setAttribute('aria-expanded', v);
		};
		b.innerHTML = icon('tune');
		b.append(el('span', { textContent: 'Fine-tune' }), svg('down', 'chev'));
		set(S.fine || !!open);
		return el('div', { class: 'page' }, b, box);
	};

	// colours
	let mine = read('oc-colours', [])
		.filter(c => /^#[0-9a-f]{6}$/.test(c))
		.slice(0, 24);
	let how = 'one';
	const used = () => {
		const n = {};
		const c = S.cfg;
		const add = v => {
			n[v] = (n[v] || 0) + 1;
		};
		add(c.skin.c[0]);
		c.eyes.c.forEach(add);
		for (const s of worn()) {
			at(c, s.id).c.forEach(add);
			c[s.id].R?.c.forEach(add);
		}
		return Object.entries(n)
			.sort((a, b) => b[1] - a[1])
			.slice(0, 14)
			.map(q => q[0]);
	};
	function one(get, set, list, how, after) {
		const rows = page();
		const inp = el('input', {
			type: 'color',
			'aria-label': 'Any colour',
			oninput: () => {
				set(inp.value);
				how();
				mark();
			},
			onchange: () => {
				commit();
				fill();
			},
		});
		const code = el('input', {
			type: 'text',
			maxLength: 7,
			spellcheck: false,
			'aria-label': 'Colour code',
			onchange: () => {
				const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(code.value.trim());
				if (m) go('#' + (m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1]).toLowerCase());
				else {
					code.value = get();
					toast('Use a code like #ff9a2e');
				}
			},
		});
		const go = c => {
			set(c);
			how();
			commit();
			mark();
		};
		const sw = c =>
			el('button', {
				class: 'sw',
				'data-c': c,
				'aria-label': 'Colour ' + c,
				style: 'background:' + c,
				onclick: () => go(c),
			});
		const row = (t, l) => el('div', { class: 'page tight' }, note(t), el('div', { class: 'pal' }, l.map(sw)));
		const mark = () => {
			for (const b of rows.querySelectorAll('[data-c]'))
				b.setAttribute('aria-pressed', b.dataset.c === get());
			inp.value = get();
			if (document.activeElement !== code) code.value = get();
			after?.();
		};
		const fill = () => {
			const u = used();
			rows.replaceChildren(
				el('div', { class: 'pal' }, list.map(sw)),
				el(
					'div',
					{ class: 'any' },
					el('label', { class: 'sw' }, 'Any colour', inp),
					code,
					el('button', {
						textContent: 'Keep',
						'aria-label': 'Keep this colour',
						onclick: () => {
							const c = get();
							mine = [c, ...mine.filter(q => q !== c)].slice(0, 24);
							write('oc-colours', mine);
							fill();
						},
					}),
				),
				...(u.length ? [row('On this character', u)] : []),
				...(mine.length ? [row('Kept', mine)] : []),
			);
			mark();
		};
		fill();
		return rows;
	}
	const stripes = l =>
		el(
			'span',
			{ class: 'stripes' },
			l.map(c => el('i', { style: 'background:' + c })),
		);
	const fxAt = (d, i) => S.cfg.fx?.[d.fx?.(i)];
	const plain = (d, i) => {
		const k = d.fx?.(i);
		const F = S.cfg.fx;
		if (!k || !F?.[k]) return;
		delete F[k];
		if (!Object.keys(F).length) delete S.cfg.fx;
	}; // a plain colour takes the living material off again
	const apply = (d, l) => {
		edit(
			() =>
				l.slice(0, d.cols.length).forEach((c, i) => {
					d.set(i, c);
					plain(d, i);
				}),
			'tint',
		);
		d.how?.();
		dock();
		synced();
	};

	function sets(d) {
		const n = d.cols.length;
		const now = () => d.cols.map((_, i) => d.get(i));
		const own = used()
			.filter(c => c !== S.cfg.skin.c[0])
			.slice(0, 4);
		const L = [
			...(d.first ? [['First colours', d.first()]] : []),
			...(own.length > 3 ? [['From this character', spread(own, n)]] : []),
			['Shades of this', spread(shades(d.get(0)), n)],
			...SETS.flatMap(([t, q]) => [
				[t, spread(q, n)],
				[t + ', swapped', spread(q, n, 1)],
			]),
		];
		const g = el(
			'div',
			{ class: 'sets' },
			L.map(([t, l]) => {
				const b = el(
					'button',
					{ onclick: () => apply(d, l) },
					stripes(l.slice(0, n)),
					el('span', { textContent: t }),
				);
				b._l = l;
				return b;
			}),
		);
		const m = () => press(g, b => same(b._l.slice(0, n), now()));
		sync.push(m);
		m();
		return g;
	}
	function copies(d) {
		const L = worn().filter(
			s => s.id !== cur.slot?.id && s.id !== 'hair' && !(s.shares && !at(S.cfg, s.id).o.own),
		);
		const rows = [
			...L.map(s => {
				const c = at(S.cfg, s.id);
				return [s.styles[c.s][0], c.c.slice(0, s.uses?.[c.s] ?? 6), thumb(s.id, c.s)];
			}),
			['Hair', S.cfg.hair.c, pic('hair.bob')],
			['Eyes', S.cfg.eyes.c, eyePic(S.cfg.eyes)],
		];
		return page(
			note('Take the colours of something else.'),
			el(
				'div',
				{ class: 'copies' },
				rows.map(([t, c, p]) =>
					el(
						'button',
						{
							onclick: () => {
								apply(
									d,
									d.cols.map((_, i) => c[i % c.length]),
								);
								toast('Colours copied from ' + t.toLowerCase());
							},
						},
						p,
						el('span', { textContent: t }),
						stripes(c),
					),
				),
			),
		);
	}
	function colourSheet(d) {
		const L = [
			['one', 'Colour'],
			...(d.cols.length > 1
				? [
						['sets', 'Sets'],
						['copy', 'Copy'],
					]
				: []),
			...(d.fx?.(col) ? [['magic', 'Magic']] : []),
		];
		if (!L.some(q => q[0] === how)) how = 'one';
		const box = el('div', { class: 'page' });
		const pat = () => {
			const o = /^(Pattern|Second sleeve)$/.test(d.cols[col]) && how === 'one' && d.pattern;
			const s = cur.slot;
			return o
				? [
						choices(
							o.l.map(([k, t]) => [k, t, k === 'plain' ? none() : o.pic(k, at(S.cfg, s.id), S.cfg)]),
							k => at(S.cfg, s.id).o.pat === k,
							k =>
								edit(q => {
									at(q, s.id).o.pat = k;
								}),
							'six',
						),
					]
				: [];
		};
		const fill = () =>
			box.replaceChildren(
				...pat(),
				how === 'sets'
					? sets(d)
					: how === 'copy'
						? copies(d)
						: how === 'magic'
							? magicSheet(
									{
										el,
										S,
										edit,
										tint,
										commit,
										toast,
										chips,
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
										mix,
										PALETTE,
										hero: () => K.hero?.(),
										prepare,
										dot: () => {
											const q = $('dock').querySelectorAll('.dot i')[col];
											const v = fxAt(d, col);
											if (q) q.style = v ? magicStyle(v) : 'background:' + d.get(col);
										},
									},
									d.fx(col),
									keep => {
										const B = $('body');
										const y = B.scrollTop;
										fill();
										if (keep !== false) B.scrollTop = y;
									},
								)
							: one(
									() => d.get(col),
									h => {
										d.set(col, h);
										plain(d, col);
									},
									(typeof d.list === 'function' ? d.list(col) : d.list) || PALETTE,
									d.how || tint,
									() => {
										const q = $('dock').querySelectorAll('.dot i')[col];
										if (q) q.style.background = d.get(col);
									},
								),
			);
		fill();
		return [
			el(
				'div',
				{ class: 'subhead' },
				L.length > 1
					? chips(
							L,
							k => how === k,
							k => {
								how = k;
								fill();
							},
						)
					: h3(d.cols[col]),
				el('button', {
					class: 'hot',
					textContent: 'Done',
					onclick: () => {
						mode = 'grid';
						body();
						dock();
					},
				}),
			),
			box,
		];
	}

	const fav = new Set(read('oc-favs', []));
	const seen = read('oc-recent', {});
	const srt = read('oc-sort', 'set');
	const F = { sort: ['set', 'az', 'new'].includes(srt) ? srt : 'set', by: {} };
	const SORT = { set: 'Usual', az: 'A to Z', new: 'Recent' };
	const favid = (s, k) => (s.pics || s.id) + '.' + k;
	const ZW = { head: 'head', face: 'head', bust: 'chest', chest: 'chest', legs: 'legs', feet: 'feet' };
	function choose(s, k, more, own) {
		S.hidden.delete(s.id);
		if (!own && s.pair) {
			side = {};
			if (S.cfg[s.id].R) alike(S.cfg, s.id, 'L');
		}
		/* from the search a pair goes on as a pair */ if (k !== 'none')
			S.wore = ZW[ZID[s.id] || s.zoom || ZOOM[homeOf(s.id)?.[0]]] || 'full';
		edit(q => {
			const c = own ? at(q, s.id) : q[s.id];
			const was = s.sug?.(c.s, q);
			const now = s.sug?.(k, q);
			if (now && (same(c.c, s.def.c) || (was && same(c.c, was)))) c.c = [...now];
			const old = c.s;
			c.s = k;
			{
				const M = START_MAT[s.id];
				if (M && c.o?.mat !== undefined && (c.o.mat === 'cotton' || c.o.mat === M[old]))
					c.o.mat = M[k] || 'cotton';
			}
			/* a fabric somebody chose stays */ K.settle?.(s, k, q, old);
			more?.(c);
			if (s.id === 'cape' && k !== 'none' && q.outer?.o.worn === 'draped') {
				q.outer.o.worn = '';
				if (q.outer.s !== 'none')
					K.toast?.('The jacket is worn as usual again: a cape takes its place on the shoulders.');
			}
		});
		if (k !== 'none') {
			seen[favid(s, k)] = Date.now();
			write('oc-recent', seen);
		}
		K.tools?.();
	}
	const heart = (s, k, after) => {
		const q = favid(s, k);
		const h = el('span', {
			class: 'fav',
			role: 'button',
			tabIndex: 0,
			'aria-label': 'Favourite ' + s.styles[k][0],
		});
		const go = e => {
			e.stopPropagation();
			e.preventDefault();
			fav.has(q) ? fav.delete(q) : fav.add(q);
			write('oc-favs', [...fav]);
			h.setAttribute('aria-pressed', fav.has(q));
			after?.();
		};
		h.onclick = go;
		h.onkeydown = e => {
			if (e.key === 'Enter' || e.key === ' ') go(e);
		};
		h.innerHTML = icon('heart');
		h.setAttribute('aria-pressed', fav.has(q));
		return h;
	};
	// a picked piece that something else hides: a pill over the character
	const under = makeCovered($('stage'), S, {
		settled: () => K.settled(),
		hero: () => K.hero(),
		nameOf: (id, k) => slotBy(id).styles[k]?.[0] || slotBy(id).name,
		redraw: () => {
			show();
			strip();
			K.tools?.();
		},
		lift: d => K.lift?.(d),
	});
	K.under = under;
	function grid(s) {
		const c = () => at(S.cfg, s.id);
		const keys = Object.keys(s.styles)
			.slice(1)
			.filter(k => !s.retired?.includes(k) || c().s === k);
		const tags = [...new Set(keys.flatMap(k => tagsOf(s, k)))];
		const g = tiles();
		const by = () => F.by[s.id] || 'All';
		const only = () => (!s.pair || s.pair === 1 || !sideOf(s.id) ? () => true : k => s.pair.includes(k));
		const head = el('div', { class: 'filter' });
		const mark = () => {
			press(g, b => b._k === c().s);
			dock();
			strip();
			synced();
		};
		const fill = () => {
			let l = keys.filter(only());
			const b = by();
			if (b === '♥') l = l.filter(k => fav.has(favid(s, k)));
			else if (b !== 'All') l = l.filter(k => tagsOf(s, k).includes(b));
			if (F.sort === 'az') l = [...l].sort((a, b) => s.styles[a][0].localeCompare(s.styles[b][0]));
			if (F.sort === 'new') l = [...l].sort((a, b) => (seen[favid(s, b)] || 0) - (seen[favid(s, a)] || 0));
			const T = l.map(k => {
				const t = tile(
					k,
					s.styles[k][0],
					c().s === k,
					() => {
						choose(s, k, null, 1);
						mark();
						sideOf(s.id) === 'R' ? under.leave() : under.look(s.id);
					},
					thumb(s.id, k),
				);
				t.append(
					heart(s, k, () => {
						if (by() === '♥') fill();
					}),
				);
				return t;
			});
			if (b === 'All')
				T.unshift(
					tile(
						'none',
						'None',
						c().s === 'none',
						() => {
							choose(s, 'none', null, 1);
							mark();
							under.leave();
						},
						none(),
					),
				);
			g.replaceChildren(
				...T,
				...(T.length
					? []
					: [
							el('p', {
								class: 'note wide',
								textContent: 'Nothing here yet. Pick something, then tap its heart to keep it here.',
							}),
						]),
			);
		};
		head.append(
			el(
				'div',
				{ class: 'ftags', role: 'group', 'aria-label': 'Show' },
				['All', '♥', ...tags].map(t => {
					const b = el('button', {
						textContent: t === '♥' ? '' : t,
						'aria-label': t === '♥' ? 'Favourites' : t,
						onclick: () => {
							F.by[s.id] = t;
							press(head.firstChild, q => q._k === t);
							fill();
							$('body').scrollTop = 0;
						},
					});
					if (t === '♥') b.innerHTML = icon('heart');
					b._k = t;
					return b;
				}),
			),
			(() => {
				const b = el('button', {
					class: 'fsort',
					onclick: () => {
						const o = Object.keys(SORT);
						F.sort = o[(o.indexOf(F.sort) + 1) % 3];
						write('oc-sort', F.sort);
						n();
						fill();
					},
				});
				const n = () => {
					b.innerHTML = icon('sort');
					b.append(SORT[F.sort]);
					b.setAttribute('aria-label', 'Order: ' + SORT[F.sort]);
				};
				n();
				return b;
			})(),
		);
		press(head.firstChild, b => b._k === by());
		fill();
		return keys.length > 5 ? page(head, g) : page(g);
	}
	// Both, left or right: only for pairs, and only while something is worn
	const sides = s => {
		if (!s?.pair) return null;
		const g = el(
			'div',
			{ class: 'switch sides', role: 'group', 'aria-label': 'Which side' },
			[
				['', 'Both'],
				['L', 'Left'],
				['R', 'Right'],
			].map(([k, t]) => {
				const b = el(
					'button',
					{
						onclick: () => {
							const was = sideOf(s.id);
							if (k === was) return;
							if (!k && was) edit(q => alike(q, s.id, was));
							side[s.id] = k;
							body(true);
							dock();
							strip();
						},
					},
					el('span', { textContent: t }),
				);
				b._k = k;
				return b;
			}),
		);
		const m = () => {
			g.hidden = S.cfg[s.id].s === 'none' || !isPair(s, S.cfg[s.id].s);
			press(g, b => b._k === sideOf(s.id));
		};
		m();
		sync.push(m);
		return g;
	};
	// The switch on pages that hold several slots, such as the three hair extras
	const switcher = p =>
		el(
			'div',
			{ class: 'switch', role: 'group', 'aria-label': 'Which one' },
			p.slots.map((id, i) => {
				const c = at(S.cfg, id);
				const b = el(
					'button',
					{
						onclick: () => {
							S.sub[p.id] = i;
							mode = 'grid';
							draw(true);
							$('body').scrollTop = 0;
							aim();
						},
					},
					el('span', { textContent: PART[id] || slotBy(id).name }),
					el('small', { textContent: c.s === 'none' ? 'None' : slotBy(id).styles[c.s][0] }),
				);
				b.setAttribute('aria-pressed', id === p.slot.id);
				sync.push(() => {
					const k = at(S.cfg, id).s;
					b.lastChild.textContent = k === 'none' ? 'None' : slotBy(id).styles[k][0];
				});
				return b;
			}),
		);

	const part = {};
	function options(s) {
		const c = () => at(S.cfg, s.id);
		const fits = o => (!o.for || o.for.includes(c().s)) && (!o.on || o.on[1].includes(c().o[o.on[0]]));
		const list = s.opts.filter(
			o => (!o.for || o.for.includes(c().s)) && !(isPair(s, c().s) && o.k === 'side'),
		);
		const G = ['Fit', 'Print', 'Fabric'].filter(g => list.some(o => groupOf(o) === g));
		const now = G.includes(part[s.id]) ? part[s.id] : G[0];
		const out = [];
		const sl = [];
		const set = (k, v) => {
			const all = s.opts.find(o => o.k === k)?.sets?.[v];
			edit(q => {
				if (all) Object.assign(at(q, s.id).o, all);
				else at(q, s.id).o[k] = v;
				if (
					s.id === 'outer' &&
					k === 'worn' &&
					v === 'draped' &&
					(q.cape.s !== 'none' || q.panels?.some(p => p.from === 'neck'))
				) {
					q.cape.s = 'none';
					if (q.panels) {
						q.panels = q.panels.filter(p => p.from !== 'neck');
						if (!q.panels.length) delete q.panels;
					}
					K.toast?.('The cape came off: the jacket takes its place. Undo brings it back.');
				}
			});
			K.touched?.(s.id, k);
		};
		if (G.length > 1)
			out.push(
				chips(
					G.map(g => [g, g]),
					g => g === now,
					g => {
						part[s.id] = g;
						body();
					},
				),
			);
		for (const o of list) {
			if (groupOf(o) !== now) continue;
			const steps = stepsOf(o, s.id);
			const val = () => c().o[o.k];
			if (o.t === 'txt') {
				const i = el('input', {
					type: 'text',
					class: 'words',
					maxLength: 14,
					value: val(),
					'aria-label': o.n,
					placeholder: o.n,
					oninput: () => {
						c().o[o.k] = i.value;
						show();
					},
					onchange: () => commit(),
				});
				const m = () => {
					i.hidden = !fits(o);
				};
				m();
				sync.push(m);
				out.push(i);
			} else if (o.t === 'rng' && o.on && !fits(o)) continue;
			else if (o.t === 'pick')
				out.push(
					h3(o.n),
					o.pic
						? choices(
								o.l.map(([k, t]) => [
									k,
									t,
									k === 'none' ? none() : o.pic(k, c(), S.cfg) || pic(s.id + '-' + o.k + '.' + k),
								]),
								k => val() === k,
								k => set(o.k, k),
							)
						: !pictured(s, o)
							? chips(
									lots(o, c().s),
									k => val() === k,
									k => set(o.k, k),
								)
							: choices(
									lots(o, c().s).map(([k, t]) => [
										k,
										t[0].toUpperCase() + t.slice(1),
										pic(optKey(s, o, k)) ||
											K.live(
												[s.id, c().s, o.k, k].join('.'),
												q => {
													const r = wearing(q, s, c().s, o, k);
													if (o.sets?.[k]) Object.assign(q[s.id].o, o.show, o.sets[k]);
													return r;
												},
												'full',
												s.rear,
												s.id,
												null,
												crops(o.k),
											),
									]),
									k => val() === k,
									k => set(o.k, k),
									'four',
								),
				);
			else if (o.t === 'rng') {
				if (steps) {
					const skirt = s.id === 'legs' && /pleats|ruffle|long|slit|mermaid/.test(c().s);
					out.push(
						h3(o.n),
						choices(
							steps.map(([t, v]) => [v, t, fitPic(s.id, o.k, v, { skirt })]),
							v => Math.abs(val() - v) < 0.13,
							v => set(o.k, v),
							'four',
						),
					);
				}
				sl.push(
					range(
						o.n,
						val,
						v => {
							c().o[o.k] = v;
							K.touched?.(s.id, o.k);
						},
						o.d,
						o.far?.[0] ?? o.lo ?? -1,
						show,
						o.far?.[1] ?? 1,
					),
				);
			}
		}
		const tg = list.filter(o => o.t === 'tog' && groupOf(o) === now);
		if (tg.length)
			out.push(
				chips(
					tg.map(o => [o.k, o.n]),
					k => !!c().o[k],
					k => {
						set(k, c().o[k] ? 0 : 1);
						if (k === 'own') dock();
					},
				),
			);
		if (
			s.id === 'top' &&
			now === 'Fit' &&
			list.some(o => o.k === 'tuckin') &&
			!/^(none|pleats|ruffle|long|slit|mermaid|dungarees)$/.test(S.cfg.legs.s)
		) {
			const b = el('button', {
				class: 'wideb',
				onclick: () => {
					edit(q => {
						const t = q.top;
						const l = q.legs;
						t.o.tuckin = 1;
						l.c = [...t.c];
						l.c[1] = t.c[0];
						/* no waistband in between */ for (const k of [
							'mat',
							'pat',
							'ps',
							'fade',
							'seams',
							'detail',
							'stitchc',
							'wear',
						])
							if (k in l.o && k in t.o) l.o[k] = t.o[k];
					});
					K.toast?.('Tucked in, and the trousers match. Change either one afterwards.');
					body(true);
				},
			});
			b.innerHTML = icon('flip');
			b.append(el('span', { textContent: 'One piece with the trousers' }));
			out.push(b);
		}
		return page(...out, fine(sl, !out.some(q => /tiles|chips/.test(q.className))));
	}

	const halves = (part, LIST, label, base = () => 0) => {
		let on = '';
		const Q = {
			get: k => {
				const c = part();
				return on === 'R' && LIST.includes(k) ? (c.R?.[k] ?? c[k] ?? base(k)) : (c[k] ?? base(k));
			},
			set: (k, v) => {
				const c = part();
				if (!LIST.includes(k) || !on) {
					c[k] = v;
					if (c.R) {
						delete c.R[k];
						if (!Object.keys(c.R).length) delete c.R;
					}
					return;
				}
				const R = (c.R ||= {});
				if (on === 'L') {
					if (R[k] === undefined) R[k] = c[k] ?? base(k);
					c[k] = v;
				} else R[k] = v;
				if (R[k] === (c[k] ?? base(k))) delete R[k];
				if (!Object.keys(R).length) delete c.R;
			},
			bar: () => {
				const g = el(
					'div',
					{ class: 'switch sides', role: 'group', 'aria-label': label },
					[
						['', 'Both'],
						['L', 'Left'],
						['R', 'Right'],
					].map(([k, t]) => {
						const b = el(
							'button',
							{
								onclick: () => {
									if (on === k) return;
									if (!k && part().R) {
										const from = on;
										edit(() => {
											const c = part();
											if (from === 'R') Object.assign(c, c.R);
											delete c.R;
										});
									}
									on = k;
									body(true);
								},
							},
							el('span', { textContent: t }),
						);
						b._k = k;
						return b;
					}),
				);
				press(g, b => b._k === on);
				return g;
			},
		};
		return Q;
	};
	const LIMB = halves(() => S.cfg.shape, SIDED, 'Which side of the body');
	const shapeOf = LIMB.get;
	const setShape = LIMB.set;
	const limbs = LIMB.bar;
	const HALF = halves(() => S.cfg.face, FACESIDED, 'Which side of the face');
	// face
	const faceSl = keys =>
		FACE.filter(f => keys.includes(f[0])).map(([k, t]) =>
			range(
				t,
				() => HALF.get(k),
				v => HALF.set(k, v),
				0,
				-2,
				show,
				2.5,
			),
		);
	const ready = key =>
		Object.fromEntries(
			Object.entries(X.features?.[key] || {}).filter(([k, q]) => k && k !== 'none' && !q.soon),
		);
	const has = key => Object.keys(ready(key)).length;
	const drawFace = () => {
		const b = el('button', { class: 'wideb', onclick: () => K.studio.open('face') });
		b.innerHTML = icon('draw');
		b.append('Draw your own face');
		return b;
	};
	// One facial feature: None where it can be left out, the plain one, then every shape the engine knows
	const fresh = (c, key) => {
		const g = { eyes: 'eye', lashes: 'lash', brows: 'brow', mouth: 'mouth', shape: 'face' }[key];
		const p = c.feat?.pts?.[g];
		if (!p) return;
		const all = { ...c.feat.pts };
		const keep = Object.fromEntries(['over', 'rest'].filter(k => p[k]).map(k => [k, p[k]]));
		if (Object.keys(keep).length) all[g] = keep;
		else delete all[g];
		c.feat = { ...c.feat, pts: all };
		if (!Object.keys(all).length) delete c.feat.pts;
	};
	const shapeIt = g => {
		if (!K.shapeFace || S.cfg.headform.s !== 'none' || (S.cfg.wholehead?.s && S.cfg.wholehead.s !== 'none'))
			return null;
		const b = el('button', { class: 'wideb', onclick: () => K.shapeFace(g) });
		b.innerHTML = icon('hand');
		b.append(el('span', { textContent: 'Shape it' }));
		return b;
	};
	const feature = (key, hide, only) => {
		const L = Object.fromEntries(Object.entries(ready(key)).filter(([k, q]) => !only || only(k, q)));
		const flag = hide === 'brows' || hide === 'lashes';
		const off = () => (flag ? !S.cfg[hide] : hide ? !!S.cfg.hide?.[hide] : false);
		const turn = (c, v) => {
			if (flag) c[hide] = v ? 0 : 1;
			else if (hide) (c.hide ||= {})[hide] = v ? 1 : 0;
		};
		const now = () => (off() ? 'none' : S.cfg.feat?.[key] || (key === 'beard' ? 'none' : ''));
		const sk = S.cfg.skin.c[0];
		const P = k =>
			pic('feat-' + key + '.' + (k || 'plain')) ||
			(has(key)
				? K.live(
						'feat-' + key + '.' + k,
						c => {
							turn(c, 0);
							(c.feat ||= {})[key] = k;
						},
						{
							shape: 'heads',
							cheeks: 'heads',
							beard: 'heads',
							mouth: 'mouths',
							nose: 'noses',
							ears: 'earside',
						}[key] || 'eyes',
						0,
						null,
						key === 'shape'
							? headPic(k, sk)
							: key === 'beard'
								? beardPic(sk)
								: /^(nose|ears|brows|lashes|mouth)$/.test(key)
									? facePic(key, 'none', sk)
									: key === 'eyes'
										? eyePic(S.cfg.eyes)
										: headPic('', sk),
					)
				: /^(nose|ears|brows|lashes|mouth)$/.test(key)
					? facePic(key, 'none', sk)
					: key === 'eyes'
						? eyePic(S.cfg.eyes)
						: svg('face'));
		const first = !only || only('', {});
		return choices(
			[
				...(first && (hide || key === 'beard') ? [['none', 'None', none()]] : []),
				...(key === 'beard' || !first ? [] : [['', 'Plain', P('')]]),
				...Object.entries(L).map(([k, q]) => [k, q.n, P(k)]),
			],
			k => now() === k,
			k => {
				if (key === 'mouth') S.wore = 'mouth';
				edit(c => {
					fresh(c, key);
					madeNow(c, key);
					if (k === 'none' && key === 'beard') c.feat.beard = '';
					else if (k === 'none') turn(c, 1);
					else {
						turn(c, 0);
						c.feat ||= {};
						if (key === 'eyes') {
							if (k === 'own') c.feat.eye = eyeNumbers(c.feat);
							else delete c.feat.eye;
						}
						c.feat[key] = k;
					}
				});
				strip();
				if (key === 'eyes') body(true);
			},
			'big',
		);
	};
	// The own eye: one slider for each number, both eyes or one alone
	const EYE = halves(
		() => (S.cfg.feat.eye ||= {}),
		EYENUM.map(q => q[0]),
		'Which eye',
		q => EYENUM.find(e => e[0] === q)[2],
	);
	const ownEye = () =>
		S.cfg.feat?.eyes !== 'own'
			? []
			: [
					h3('Your own eye'),
					EYE.bar(),
					...EYENUM.map(([k, t, mid, span, lo, hi]) =>
						range(
							t,
							() => (EYE.get(k) - mid) / span,
							v => EYE.set(k, Math.round(Math.min(hi, Math.max(lo, mid + v * span)) * 100) / 100),
							0,
							Math.max(-3, (lo - mid) / span),
							show,
							Math.min(4, (hi - mid) / span),
						),
					),
				];
	const marksNow = () => (K.hero()?.remark ? K.hero().remark(bodyLook(S.cfg)) : show());
	const topOf = e => e.top || mix(tone(e.c[0])[0], '#12060c', 0.45); // without a colour of its own the top is a dark shade of the eye
	const eyeDock = () => {
		const e = () => S.cfg.eyes;
		const two = () => (e().c2 ||= [...e().c]);
		const L = [
			[
				'Colour',
				() => e().c[0],
				h => {
					e().c[0] = h;
				},
			],
			[
				'Glow',
				() => e().c[1],
				h => {
					e().c[1] = h;
				},
			],
			[
				'Top',
				() => topOf(e()),
				h => {
					e().top = h;
				},
			],
			...(e().low
				? [
						[
							'Bottom',
							() => e().low,
							h => {
								e().low = h;
							},
						],
					]
				: []),
			...(e().c2
				? [
						[
							'Other eye',
							() => (e().c2 || e().c)[0],
							h => {
								two()[0] = h;
							},
						],
						[
							'Other glow',
							() => (e().c2 || e().c)[1],
							h => {
								two()[1] = h;
							},
						],
					]
				: []),
			[
				'Eye whites',
				() => S.cfg.sclera,
				h => {
					S.cfg.sclera = h;
				},
			],
		];
		return {
			cols: L.map(q => q[0]),
			get: i => L[i][1](),
			set: (i, h) => {
				L[i][2](h);
				madeNow(S.cfg, 'eyes');
			},
		};
	};
	const single = (n, k) => () => ({
		cols: [n],
		get: () => S.cfg[k],
		set: (i, h) => {
			S.cfg[k] = h;
		},
	});
	const markDock = () => ({
		cols: ['Lines', 'Paint'],
		get: i => S.cfg.marks.c[i],
		set: (i, h) => {
			S.cfg.marks.c[i] = h;
		},
		how: marksNow,
	});
	const markPage = () => {
		const on = k => S.cfg.marks.on.includes(k);
		const L = groups()
			.map(([t, l]) => [t, l.filter(k => !REPLACED.includes(k) || on(k))])
			.filter(g => g[1].length);
		return page(
			el(
				'div',
				{ class: 'chips' },
				el('button', {
					textContent: 'Take all markings off',
					onclick: () => {
						edit(c => {
							c.marks.on = [];
						}, 'marks');
						synced();
					},
				}),
			),
			...L.flatMap(([t, l]) => [
				h3(t),
				choices(
					l.map(k => [k, MARKS[k][0], markPic(k, el, S.cfg.skin.c[0])]),
					on,
					k =>
						edit(c => {
							c.marks.on = on(k) ? c.marks.on.filter(q => q !== k) : [...c.marks.on, k].slice(-12);
						}, 'marks'),
				),
			]),
			fine([
				range(
					'Strength',
					() => S.cfg.marks.a,
					v => {
						S.cfg.marks.a = v;
					},
					1,
					0.1,
					marksNow,
				),
			]),
		);
	};

	// pages that are not a wardrobe slot
	const skins = () => ({
		cols: ['Skin', 'Undersuit'],
		get: i => (i ? S.cfg.suit : S.cfg.skin.c[0]),
		set: (i, h) => {
			if (i) S.cfg.suit = h;
			else S.cfg.skin.c[0] = h;
		},
		fx: i => (i ? null : 'skin.0'),
		list: i => (i ? [...SUITS, ...PALETTE.filter(c => !SUITS.includes(c))] : [...SKINS, ...PALETTE]),
	});
	const shapeSl = keys =>
		SHAPE.filter(q => keys.includes(q[0])).map(([k, t, lo, hi]) =>
			range(
				t,
				() => shapeOf(k),
				v => setShape(k, v),
				0,
				lo ?? -1,
				show,
				hi,
			),
		);
	const PARTS = BODYROWS.flatMap(r => r[2].flatMap(q => Object.keys(q[1])));
	const duo = l =>
		el(
			'div',
			{ class: 'duo' },
			l.map(([t, g]) => page(h3(t), g)),
		);
	const near = v => Object.entries(v).every(([k, q]) => Math.abs(shapeOf(k) - q) < 0.13);
	// Lays one colour set over everything worn. Skin and fur stay as they are
	const over = { clothes: 1, hair: 0, eyes: 0 };
	const BEAST =
		/^(coat|headform|ears|tail|horns|wings|extras|pawhands|pawfeet|wholehead|hscreen|heyes|hmouth)$/;
	function dressIn(q, c, o = over) {
		let i = 0;
		if (o.clothes)
			for (const s of SLOTS) {
				const t = at(c, s.id);
				if (t.s === 'none' || BEAST.test(s.id) || s.shares || s.id === 'hair') continue;
				const n = { top: 0, outer: 2, legs: 1, shoes: 3 }[s.id] ?? i++ % 4;
				t.c = spread(q, t.c.length, n);
				if (c[s.id].R) c[s.id].R.c = spread(q, t.c.length, n + 1);
			}
		if (o.hair) c.hair.c = c.hair.c.map((_, j) => q[(j + 1) % 4]);
		if (o.eyes) c.eyes.c = [q[2], q[3]];
	}
	const SK = skinPages(K, {
		page,
		chips,
		choices,
		h3,
		note,
		fine,
		range,
		none,
		strip,
		dock,
		body,
		marksNow,
		skins: () => ({ ...skins(), list: [...SKINS, ...PALETTE] }),
		gloves: () => openSlot('handwear'),
	});
	const P = {
		body: () => [
			{
				id: 'shape',
				n: 'Body',
				ic: 'body',
				zone: 'full',
				dock: skins,
				make: () =>
					page(
						duo([
							...(petit.on
								? [
										[
											'Type',
											choices(
												KINDS.map(([k, t]) => [k, t, pic('kind.' + k) || svg('body')]),
												k => S.cfg.kind === k,
												k => K.setKind(k),
											),
										],
									]
								: []),
							[
								'Build',
								choices(
									BODIES.map(([k, t]) => [k, t, pic('frame-' + k + '.Balanced') || svg('body')]),
									k => S.cfg.body === k,
									k => {
										edit(c => {
											if (c.hair.s === FIRSTHAIR[c.body]) c.hair.s = FIRSTHAIR[k];
											c.body = k;
											if (c.kind !== 'petit') firstFace(c, k);
										});
										draw(true);
									},
								),
							],
						]),
						h3('Figure'),
						choices(
							FRAMES.map(([t]) => [t, t, pic('frame-' + S.cfg.body + '.' + t) || svg('body')]),
							t =>
								same(
									Object.entries(S.cfg.shape)
										.filter(q => q[1])
										.sort(),
									Object.entries(FRAMES.find(q => q[0] === t)[1]).sort(),
								),
							t =>
								edit(c => {
									c.shape = { ...FRAMES.find(q => q[0] === t)[1] };
								}),
						),
						h3('Base layer'),
						note('Worn under everything. In two pieces the belly is bare, for crop tops and open jackets.'),
						chips(
							[
								['one', 'One piece'],
								['two', 'Top and shorts'],
							],
							k => S.cfg.under.cut === k,
							k =>
								edit(c => {
									c.under.cut = k;
								}),
						),
						range(
							'Length of the shorts',
							() => -S.cfg.under.leg,
							v => {
								S.cfg.under.leg = -v;
							},
						),
						fine(
							shapeSl([
								'height',
								'head',
								'crown',
								'neck',
								'necklen',
								'trunk',
								'depth',
								'torso',
								'hips',
								'legs',
								'arms',
								'feet',
							]),
						),
					),
			},
			...(Object.keys(petit.species).length
				? [
						{
							id: 'species',
							n: 'Animal',
							ic: 'animal',
							zone: 'full',
							make: () =>
								page(
									note('Stay human, or start from an animal and change anything you like.'),
									choices(
										[
											['', 'Human', pic('kind.' + S.cfg.kind) || svg('body')],
											...Object.entries(petit.species).map(([k, p]) => [
												k,
												p.n,
												pic('species.' + k) || svg('animal'),
											]),
										],
										k => (S.cfg.species || '') === k,
										k => {
											edit(c => (k ? K.animal(c, k) : K.human(c)));
											strip();
										},
									),
								),
						},
					]
				: []),
			{
				id: 'parts',
				n: 'Parts',
				pic: () => bodyPic(S.cfg.shape, 'shoulders'),
				zone: 'full',
				dock: skins,
				make: () =>
					page(
						...BODYROWS.flatMap(([t, p, l]) => [
							h3(t),
							choices(
								l.map(([n, v]) => [n, n, bodyPic(v, p)]),
								n => near(l.find(q => q[0] === n)[1]),
								n =>
									edit(() => {
										for (const [k, v] of Object.entries(l.find(q => q[0] === n)[1])) setShape(k, v);
									}),
								'four',
							),
						]),
						h3('Arms, hands, legs and feet'),
						limbs(),
						fine(shapeSl(SIDED), 1),
						fine(
							shapeSl(
								[...new Set([...PARTS, 'bulk', 'trunk', 'depth', 'upleg', 'loleg'])].filter(
									k => !SIDED.includes(k),
								),
							),
						),
					),
			},
			SK.skinmarks,
			{
				id: 'sets',
				n: 'Colour sets',
				ic: 'palette',
				zone: 'full',
				make: () =>
					page(
						note('Dress the whole character in one set of colours.'),
						chips(
							[
								['clothes', 'Clothes'],
								['hair', 'Hair'],
								['eyes', 'Eyes'],
							],
							k => !!over[k],
							k => {
								over[k] = over[k] ? 0 : 1;
							},
						),
						el(
							'div',
							{ class: 'sets' },
							SETS.map(([t, q]) =>
								el(
									'button',
									{ onclick: () => edit(c => dressIn(q, c), 'tint') },
									stripes(q),
									el('span', { textContent: t }),
								),
							),
						),
					),
			},
		],
		face: () => {
			const sk = S.cfg.skin.c[0];
			const beast = S.cfg.headform.s !== 'none';
			const L = [
				{
					id: 'faceshape',
					n: 'Face shape',
					pic: () => headPic(S.cfg.feat?.shape || '', sk),
					zone: 'head',
					make: () =>
						page(
							shapeIt('face'),
							h3('Ready faces'),
							choices(
								Object.entries(READYFACES).map(([k, q]) => [
									k,
									q.n,
									pic('faceset.' + k) ||
										K.live('faceset.' + k, c => putFace(c, k), 'heads', 0, null, headPic(q.feat.shape, sk)),
								]),
								k => faceOn(S.cfg, k),
								k => {
									edit(c => putFace(c, k));
									strip();
								},
								'big',
							),
							h3('Face shape'),
							feature('shape'),
							...(has('cheeks') ? [h3('Cheeks'), feature('cheeks')] : []),
							fine(faceSl(['cheeks', 'jaw', 'chin']), !has('shape')),
						),
				},
				{
					id: 'eyeshape',
					n: 'Eyes',
					pic: () => eyePic(S.cfg.eyes),
					zone: 'face',
					dock: eyeDock,
					make: () =>
						page(
							shapeIt('eye'),
							h3('Clear eyes'),
							feature('eyes', 'eyes', (k, q) => !!q.set),
							h3('More shapes'),
							feature('eyes', 'eyes', (k, q) => !q.set),
							...ownEye(),
							...(S.cfg.headform.s !== 'none'
								? [note('Nose, ears and fur of an animal head are on the Animal tab.')]
								: []),
							drawFace(),
							HALF.bar(),
							fine(faceSl(['eyeSize', 'eyeWide', 'eyeTall', 'eyeTilt', 'eyeGap', 'eyeHigh']), 1),
						),
				},
				{
					id: 'eyes',
					n: 'Eye colour',
					ic: 'eye',
					zone: 'face',
					dock: eyeDock,
					make: () => {
						const grp = (key, L) =>
							choices(
								L.map(([k, t]) => [
									k,
									k === 'none' ? (key === 'pupil' ? 'No pupil' : 'No shine') : t,
									eyePic({ ...S.cfg.eyes, [key]: k }),
								]),
								k => S.cfg.eyes[key] === k,
								k => {
									edit(c => {
										c.eyes[key] = k;
										madeNow(c, 'eyes');
									}, 'tint');
									body(true);
									strip();
								},
							);
						return page(
							(S.cfg.hide?.eyes || X.features?.eyes?.[S.cfg.feat?.eyes]?.noColour) &&
								note('These eyes hide the colour. Your choice is kept for other eye shapes.'),
							chips(
								[
									[0, 'Matching eyes'],
									[1, 'Two eye colours'],
								],
								k => !!S.cfg.eyes.c2 === !!k,
								k => {
									edit(c => {
										c.eyes.c2 = k ? c.eyes.c2 || ['#22a8a0', '#e8ffb0'] : null;
									}, 'tint');
									dock();
								},
							),
							h3('Pupil'),
							grp('pupil', X.pupils),
							h3('Colour style'),
							grp('style', X.styles),
							h3('Shine'),
							grp('shine', X.shines),
							chips(
								[
									['sh2', 'Second highlight'],
									['top', 'Own top colour'],
									['low', 'Own bottom colour'],
								],
								k => (k === 'low' ? !!S.cfg.eyes.low : k === 'top' ? !!S.cfg.eyes.top : S.cfg.eyes.sh2 !== 0),
								k => {
									edit(c => {
										if (k === 'top') c.eyes.top = c.eyes.top ? null : topOf(c.eyes);
										else if (k === 'low') {
											if (c.eyes.low) delete c.eyes.low;
											else {
												c.eyes.low = c.eyes.c[1];
												if (c.eyes.style !== 'gem') c.eyes.style = 'gem';
											}
										} else c.eyes.sh2 = c.eyes.sh2 === 0 ? 1 : 0;
									}, 'tint');
									body(true);
									dock();
									strip();
								},
							),
							fine(
								[
									['shsize', 'Shine size', 1],
									['shx', 'Shine sideways', 1],
									['shy', 'Shine height', -1],
								]
									.map(([k, n, s]) =>
										range(
											n,
											() => (S.cfg.eyes[k] || 0) * s || 0,
											v => {
												S.cfg.eyes[k] = v * s || 0;
											},
											0,
											-1,
											tint,
										),
									)
									.concat(
										range(
											'Eye glow',
											() => S.cfg.eyes.glow,
											v => {
												S.cfg.eyes.glow = v;
											},
											0,
											0,
										),
									),
							),
						);
					},
				},
				{
					id: 'lashes',
					n: 'Lashes',
					pic: () => facePic('lashes', 0, sk),
					zone: 'face',
					dock: single('Lashes', 'lash'),
					make: () => page(shapeIt('lash'), feature('lashes', 'lashes')),
				},
				{
					id: 'brows',
					n: 'Brows',
					pic: () => facePic('brows', 0, sk),
					zone: 'face',
					dock: single('Brows', 'brow'),
					make: () =>
						page(
							shapeIt('brow'),
							feature('brows', 'brows'),
							HALF.bar(),
							fine(faceSl(['browHigh', 'browTilt', 'browGap']), 1),
						),
				},
				{
					id: 'nose',
					n: 'Nose',
					pic: () => facePic('nose', 0, sk),
					zone: 'face',
					make: () => page(feature('nose', 'nose'), drawFace(), fine(faceSl(['nose']), !has('nose'))),
				},
				{
					id: 'mouth',
					n: 'Mouth',
					pic: () => facePic('mouth', S.cfg.fangs, sk),
					zone: 'face',
					make: () =>
						page(
							shapeIt('mouth'),
							feature('mouth', 'mouth'),
							h3('Teeth'),
							choices(
								FANGS.map(([k, t]) => [k, t, facePic('mouth', k, sk)]),
								k => S.cfg.fangs === k,
								k => {
									S.wore = 'mouth';
									edit(c => {
										c.fangs = k;
									});
									strip();
								},
							),
							drawFace(),
							HALF.bar(),
							fine(faceSl(['mouthCorner', 'mouthTilt', 'mouthSide', 'mouthWide', 'mouthHigh']), 1),
						),
				},
				{
					id: 'humanears',
					n: 'Ears',
					pic: () => facePic('ears', 0, sk),
					zone: 'head',
					make: () =>
						page(
							feature('ears', 'ears'),
							note('Animal ears are on the Animal tab. They replace these.'),
							drawFace(),
						),
				},
				...(has('beard')
					? [
							{
								id: 'beard',
								n: 'Beard',
								pic: () => beardPic(sk),
								zone: 'face',
								make: () => page(feature('beard')),
							},
						]
					: []),
				{ id: 'marks', n: 'Markings', ic: 'sparkle', zone: 'face', dock: markDock, make: markPage },
				SK.makeup,
				...slotPages('face'),
				{ id: 'draw', n: 'Draw', ic: 'draw', act: () => K.studio.open('face') },
			];
			return beast ? L.filter(p => !/^(faceshape|brows|nose|humanears|beard)$/.test(p.id)) : L;
		},
		hair: () => [
			{
				id: 'cuts',
				n: 'Haircuts',
				pic: () => {
					const k = Object.keys(CUTS).find(k => cutOn(S.cfg, k)) || Object.keys(CUTS)[0];
					return pic('hairset.' + k) || svg('hair');
				},
				zone: 'head',
				make: () => {
					const keys = Object.keys(CUTS);
					const tags = [...new Set(keys.flatMap(cutTags))];
					const by = () => F.by.cuts || 'All';
					const box = el('div', { class: 'page' });
					const fill = () => {
						sync = sync.filter(f => !f.cuts);
						const n = sync.length;
						box.replaceChildren(
							choices(
								keys
									.filter(k => by() === 'All' || cutTags(k).includes(by()))
									.map(k => [
										k,
										CUTS[k].n,
										pic('hairset.' + k) || K.live('hairset.' + k, c => cut(c, k), 'head', 0, 'hairset'),
									]),
								k => cutOn(S.cfg, k),
								k => {
									S.tips = false;
									for (const id of ['hair', 'fringe', 'sidelocks', 'backhair', 'hx1', 'hx2', 'hx3'])
										S.hidden.delete(id);
									S.hairAuto = null;
									edit(c => cut(c, k));
									S.wore = 'head';
									dock();
									strip();
								},
							),
						);
						for (const f of sync.slice(n)) f.cuts = 1;
					};
					const g = chips(
						['All', ...tags].map(t => [t, t]),
						t => by() === t,
						t => {
							F.by.cuts = t;
							fill();
						},
					);
					g.classList.add('line');
					fill();
					return page(
						g,
						hairWide(),
						box,
						note('Each one sets the front, sides, back, extras and colours. Change any part afterwards.'),
					);
				},
				dock: () => ({
					cols: ['Hair', 'Tips', 'Streak or ties', 'Underneath'],
					get: i => S.cfg.hair.c[i],
					set: (i, v) => {
						S.cfg.hair.c[i] = v;
					},
					fx: i => 'hair.' + i,
				}),
			},
			...slotPages('hair'),
			...(S.cfg.locks && K.locks ? [{ id: 'locks', n: 'Own locks', ic: 'pen', act: () => K.locks() }] : []),
		],
		vibe: () => [
			{
				id: 'light',
				n: 'Look',
				ic: 'eye',
				zone: 'full',
				make: () => {
					const pick = k =>
						edit(c => {
							const g = k === 'game';
							c.light = k;
							c.hair.o.build = g ? 'chunk' : 'lock';
							if (g && c.eyes.style === 'clear' && !c.blank) c.eyes.style = 'gem';
							else if (!g && c.eyes.style === 'gem') c.eyes.style = 'clear';
						});
					return page(
						note(
							'Changes the light, the hair and the eyes together. Hair and eyes can still be set on their own pages.',
						),
						choices(
							[
								['game', 'Game', svg('eye')],
								['drawn', 'Drawn', svg('pen')],
							],
							k => S.cfg.light === k,
							pick,
							'big',
						),
						h3('Hair made of'),
						chips(
							[
								['chunk', 'Broad chunks'],
								['lock', 'Round locks'],
							],
							k => (S.cfg.hair.o.build || 'lock') === k,
							k =>
								edit(c => {
									c.hair.o.build = k;
								}),
						),
					);
				},
			},
			{
				id: 'persona',
				n: 'Personality',
				ic: 'vibe',
				zone: 'full',
				make: () => {
					const say = note(PERSONA[S.cfg.persona]?.about || '');
					return page(
						say,
						choices(
							Object.keys(PERSONA).map(k => [k, PERSONA[k].n, pic('persona.' + k) || svg('vibe')]),
							k => S.cfg.persona === k,
							k => {
								S.cfg.persona = k;
								commit();
								say.textContent = PERSONA[k].about || '';
								const l = K.life();
								if (l) {
									l.setPersona(k);
									K.move('Idle');
									l.fidget();
								}
							},
						),
						note('Changes how they stand, walk, run, fidget and react. Tap your character to see.'),
					);
				},
			},
			{
				id: 'flow',
				n: 'Movement',
				ic: 'shuffle',
				zone: 'full',
				make: () => {
					const set = v => {
						S.cfg.flow = v;
						const s = K.hero()?.springs;
						if (s) s.amount = v < 0 ? 1 + v : 1 + v * 0.9;
					};
					return page(
						note('How much hair, clothes and tails swing.'),
						choices(
							[
								[-1, 'Still', 'none'],
								[0, 'Calm', 'body'],
								[0.8, 'Lively', 'walk'],
							].map(([v, t, i]) => [v, t, svg(i)]),
							v => Math.abs((S.cfg.flow || 0) - v) < 0.05,
							v => {
								set(v);
								commit();
							},
							'big',
						),
						fine([
							range(
								'Movement',
								() => S.cfg.flow || 0,
								set,
								0,
								-1,
								() => {},
							),
						]),
					);
				},
			},
			{
				id: 'moves',
				n: 'Moves',
				ic: 'walk',
				zone: 'full',
				make: () => {
					const g = tiles(
						...K.MOVES.map(([t]) =>
							tile(
								t,
								t,
								S.move === t,
								() => {
									K.move(t);
									press(g, b => b._k === t);
								},
								pic('move.' + t),
							),
						),
					);
					g.id = 'moves';
					return page(g);
				},
			},
			...(K.POSES?.length || K.canHold
				? [
						{
							id: 'poses',
							n: 'Poses',
							ic: 'body',
							zone: 'full',
							make: () => {
								const g = tiles(
									tile(
										'Idle',
										'Stand',
										S.move === 'Idle',
										() => {
											K.move('Idle');
										},
										svg('body'),
									),
									...K.POSES.map(([k, t]) =>
										tile(
											'pose.' + k,
											t,
											S.move === 'pose.' + k,
											() => K.hold(k),
											pic('pose.' + k) || K.posePic(k),
										),
									),
								);
								g.id = 'moves';
								const row = s => {
									const c = choices(
										[
											['', 'Free', svg('shuffle')],
											...HANDS.map(([k, t]) => {
												const p = pic('hand.' + k) || K.handPic(k);
												if (s === 'R') p.style.scale = '-1 1';
												return [k, t, p];
											}),
										],
										k => (S.cfg.hands?.[s] || '') === k,
										k => {
											edit(q => {
												const h = { ...(q.hands || {}) };
												if (k) h[s] = k;
												else delete h[s];
												if (Object.keys(h).length) q.hands = h;
												else delete q.hands;
											});
											if (S.move !== 'Idle') {
												K.move('Idle');
												press(g, b => b._k === 'Idle');
											}
										},
										'seven',
									);
									return c;
								};
								return page(
									...(K.POSES?.length ? [note('Holds still until you pick something else.'), g] : []),
									...(K.canHold
										? [
												h3('Left hand'),
												row('L'),
												h3('Right hand'),
												row('R'),
												note('Hands show while standing. Walking, moves and poses use their own.'),
											]
										: []),
								);
							},
						},
					]
				: []),
			{
				id: 'scene',
				n: 'Backdrop',
				ic: 'scene',
				zone: 'full',
				make: () =>
					page(
						choices(
							SCENES.map(([t, [a, b, c, calm]], i) => [
								i,
								t,
								el('i', {
									class: 'pic',
									style: calm
										? `background:radial-gradient(circle at 50% 42%,${b} 0,${a} 78%)`
										: `background:linear-gradient(110deg,${a} 34%,${b} 34.5% 58%,${c} 58.5%)`,
								}),
							]),
							k => S.cfg.scene === k,
							k =>
								edit(q => {
									q.scene = k;
								}, 'look'),
						),
					),
			},
		],
	};
	const ZOOM = {
		hair: 'head',
		head: 'head',
		animal: 'full',
		top: 'chest',
		legs: 'legs',
		gear: 'chest',
		face: 'head',
	};
	const ZID = {
		shoes: 'feet',
		socks: 'feet',
		...Object.fromEntries(
			[
				'ears',
				'sideears',
				'horns',
				'headform',
				'muzzle',
				'beak',
				'nosetip',
				'teeth',
				'tongue',
				'whiskers',
				'cheekfur',
				'jowls',
				'chinfur',
				'browfur',
				'forelock',
				'mane',
				'crest',
				'gills',
				'eyemark',
			].map(k => [k, 'head']),
		),
	};

	const OWN = {
		panels: [
			'Layers',
			'<path d="M15 14h18l9 25q-4.500 3-9 0t-9 0-9 0-9 0z" fill="#ff7a3c"/><path d="M16 11h16l7 19q-3.750 2.600-7.500 0t-7.500 0-7.500 0-7.500 0z" fill="#f1f3fa"/><path d="M18 8h12l6 13q-3 2.200-6 0t-6 0-6 0-6 0z" fill="#ffc23d"/>',
		],
		place: [
			'Place',
			'<path d="M24 8l5 10 11 1.600-8 7.800 1.900 11L24 33.200 14.100 38.400l1.900-11-8-7.800 11-1.600z" fill="#ffc23d"/>',
		],
		strips: [
			'Strips',
			'<path d="M6 34Q24 4 42 34" fill="none" stroke="#ff7a3c" stroke-width="8"/><path d="M6 34Q24 4 42 34" fill="none" stroke="#fff" stroke-width="1.500" stroke-dasharray="3 3"/><rect x="18" y="12" width="12" height="14" rx="2" fill="none" stroke="#f1f3fa" stroke-width="3"/>',
		],
		shapes: [
			'Shapes',
			'<path d="M24 5l10 17H14z" fill="#ffc23d"/><circle cx="15" cy="32" r="9" fill="#6fb4ff"/><rect x="27" y="24" width="16" height="16" rx="2" fill="#ff7a3c"/>',
		],
	};
	const ownPic = k => {
		const q = el('i', { class: 'pic ownpic' });
		q.style.cssText = 'display:grid;place-items:center;background-image:linear-gradient(#6a7493,#3d455f)';
		q.innerHTML = `<svg viewBox="0 0 48 48" width="84%" height="84%" aria-hidden="true">${OWN[k][1]}</svg>`;
		return q;
	};
	const buildOwn = () =>
		page(
			h3('Build your own'),
			el(
				'div',
				{ class: 'stwo ownrow' },
				['strips', 'shapes', 'panels']
					.filter(k => K[k])
					.map(k => {
						const b = el(
							'button',
							{ class: 'sbig', onclick: () => open('gear', k) },
							ownPic(k),
							el('span', { textContent: OWN[k][0] }),
						);
						b.firstChild.style.cssText += ';width:44px;height:44px;border-radius:8px';
						return b;
					}),
			),
		);
	P.gear = () => [
		...(K.place
			? [
					{
						id: 'place',
						n: 'Place',
						ic: 'place',
						pic: () => ownPic('place'),
						zone: 'chest',
						dock: () => K.place.dock(),
						make: () => {
							const p = K.place.page({ page, h3, note, fine, range });
							return K.place.dock() ? p : page(buildOwn(), p);
						},
					},
				]
			: []),
		...(K.strips
			? [
					{
						id: 'strips',
						n: 'Strips',
						ic: 'strips',
						pic: () => ownPic('strips'),
						zone: 'chest',
						dock: () => K.strips.dock(),
						make: () => K.strips.page({ page, h3, note, fine, range }),
					},
				]
			: []),
		...(K.shapes
			? [
					{
						id: 'shapes',
						n: 'Shapes',
						ic: 'shapes',
						pic: () => ownPic('shapes'),
						zone: 'chest',
						dock: () => K.shapes.dock(),
						make: () => K.shapes.page({ page, h3, note, fine, range }),
					},
				]
			: []),
		...(K.panels
			? [
					{
						id: 'panels',
						n: 'Layers',
						ic: 'panels',
						pic: () => ownPic('panels'),
						zone: K.panels.zone(),
						dock: () => K.panels.dock(),
						make: () => K.panels.page({ page, h3, note, fine, range }),
					},
				]
			: []),
		...slotPages('gear'),
	];
	// A page made of wardrobe slots. With several slots, `slot` is the one its switch points at
	const slotPages = t =>
		pagesOf(t).map(p => {
			const s = slotBy(p.slots[Math.min(S.sub[p.id] || 0, p.slots.length - 1)]);
			return { ...p, slot: s, zone: ZID[s.id] || s.zoom || ZOOM[t] || 'full', rear: s.rear };
		});
	const pages = t =>
		P[t]
			? P[t]()
			: [
					...slotPages(t),
					...(t === 'head' && S.cfg.hat?.s === 'own' && K.bendHat
						? [{ id: 'bendhat', n: 'Pull the hat', ic: 'line', act: () => K.bendHat() }]
						: []),
					...(t === 'animal' && S.cfg.tail?.s === 'own' && K.bendTail
						? [{ id: 'bendtail', n: 'Bend it', ic: 'line', act: () => K.bendTail() }]
						: []),
					...(t === 'animal' && !/^(none|own)$/.test(S.cfg.ears?.s || 'none') && K.pullEars
						? [{ id: 'pullears', n: 'Move ears', ic: 'hand', act: () => K.pullEars() }]
						: []),
					...(t === 'animal' && !/^(none|own|halo)$/.test(S.cfg.horns?.s || 'none') && K.pullHorns
						? [{ id: 'pullhorns', n: 'Move horns', ic: 'hand', act: () => K.pullHorns() }]
						: []),
					...(t === 'animal' && S.cfg.horns?.s === 'own' && K.bendHorns
						? [{ id: 'bendhorns', n: 'Bend horns', ic: 'line', act: () => K.bendHorns() }]
						: []),
					...(t === 'animal' && S.cfg.ears?.s === 'own' && K.bendEars
						? [{ id: 'bendears', n: 'Bend ears', ic: 'line', act: () => K.bendEars() }]
						: []),
				];

	// drawing it all
	let cur = null;
	let mode = 'grid';
	let col = 0;
	const tabsFor = () => {
		if (!TABS.some(t => t[0] === S.tab)) S.tab = 'body';
	};
	function strip() {
		const L = pages(S.tab);
		const box = $('slots');
		const x = box.scrollLeft;
		box.classList.toggle('many', L.length > 8);
		box.classList.toggle('full', L.length === 8);
		box.style.setProperty('--n', Math.max(5, L.length > 8 ? Math.ceil(L.length / 2) : L.length));
		box.replaceChildren(
			...L.map(p => {
				const on = p.slots?.filter(id => at(S.cfg, id).s !== 'none') || [];
				const main = on.includes(p.slot?.id) ? p.slot.id : on[0];
				const i = p.slots
					? main
						? thumb(main, at(S.cfg, main).s)
						: ghost(p)
					: p.pic?.() || svg(p.ic || S.tab);
				const b = el(
					'button',
					{
						onclick: () => {
							if (p.act) return p.act();
							S.panel[S.tab] = p.id;
							mode = 'grid';
							draw();
						},
					},
					i,
					el('span', { textContent: p.n }),
				);
				if (on.some(id => S.hidden.has(id))) b.append(svg('closed', 'veil'));
				else if (main) b.append(el('i', { class: 'worn' }));
				b.setAttribute('aria-pressed', p.id === cur?.id);
				b.setAttribute('aria-label', p.n + (p.slots ? (main ? ', worn' : ', none') : ''));
				return b;
			}),
		);
		box.scrollLeft = x;
	}
	// Colours and actions of the open page
	const dockOf = () => {
		if (!cur) return null;
		if (!cur.slot) return cur.dock?.() || null;
		const s = cur.slot;
		const c = at(S.cfg, s.id);
		if (c.s === 'none') return null;
		const tune = s.opts.some(o => (!o.for || o.for.includes(c.s)) && !(isPair(s, c.s) && o.k === 'side'));
		const fk = s.id + (s.pair && sideOf(s.id) === 'R' && S.cfg[s.id].o.side !== 'right' ? 'R' : '');
		if (s.shares)
			return {
				cols: ['Hair', 'Tips', 'Streak or ties', 'Underneath', ...(c.o.own ? ['Own colour'] : [])],
				get: i => (i === 4 ? at(S.cfg, s.id).c[0] : S.cfg.hair.c[i]),
				set: (i, v) => {
					if (i === 4) at(S.cfg, s.id).c[0] = v;
					else S.cfg.hair.c[i] = v;
				},
				tune,
				fx: i => (i === 4 ? s.id + '.0' : 'hair.' + i),
			};
		const n = s.uses?.[c.s] ?? s.cols.length;
		const two = c.o.split && s.opts.some(o => o.k === 'split' && (!o.for || o.for.includes(c.s)));
		return {
			cols: (s.names?.[c.s] || s.cols).slice(0, n).map(t => (two && t === 'Pattern' ? 'Second sleeve' : t)),
			first: () => s.sug?.(c.s, S.cfg) || s.def.c,
			get: i => at(S.cfg, s.id).c[i],
			set: (i, h) => {
				at(S.cfg, s.id).c[i] = h;
			},
			fx: i => fk + '.' + i,
			tune,
			draw: s.ink,
			shape: K.shape && canPull(S.cfg, s.id) && s.id,
			pattern: s.opts.find(o => o.k === 'pat' && (!o.for || o.for.includes(c.s))),
		};
	};

	function hairWide() {
		if (!K.reshape || !S.cfg.locks) return '';
		const b = el('button', { class: 'wideb', onclick: () => K.reshape() });
		b.innerHTML = icon('pen');
		b.append(el('span', { textContent: 'Reshape this haircut' }));
		return b;
	} // the way into the locks, on the haircuts page and on front, sides and back
	function shapeWide() {
		const b = el('button', {
			class: 'wideb',
			id: 'shapeit',
			onclick: () => {
				const q = dockOf()?.shape;
				if (q) K.shape(q);
			},
		});
		b.innerHTML = icon('pulls');
		b.append(el('span', { textContent: 'Shape it' }));
		b.style.display = dockOf()?.shape ? '' : 'none';
		return b;
	}
	function dock() {
		const d = dockOf();
		const D = $('dock');
		const wide = $('shapeit');
		if (wide) wide.style.display = d?.shape ? '' : 'none';
		D.hidden = !d;
		K.tools?.();
		if (!d) {
			if (mode !== 'grid') {
				mode = 'grid';
				body();
			}
			return;
		}
		const dots = d.cols.map((t, i) => {
			const b = el(
				'button',
				{
					class: 'dot',
					'aria-label': t + ' colour',
					onclick: () => {
						if (mode === 'colour' && col === i && /one|magic/.test(how)) mode = 'grid';
						else {
							mode = 'colour';
							col = i;
							how = fxAt(d, i) ? 'magic' : 'one';
						}
						body();
						dock();
					},
				},
				el('i', { style: fxAt(d, i) ? magicStyle(fxAt(d, i)) : 'background:' + d.get(i) }),
				el('span', { textContent: SHORT[t] || t }),
			);
			b.setAttribute('aria-pressed', mode === 'colour' && col === i);
			return b;
		});
		const act = (k, t, on, fn) => {
			const b = el('button', { class: 'dact', onclick: fn });
			b.innerHTML = icon(k);
			b.append(el('span', { textContent: t }));
			b.setAttribute('aria-pressed', on);
			return b;
		};
		D.replaceChildren(
			el('div', { class: 'dots', role: 'group', 'aria-label': 'Colours' }, dots),
			...(d.tune
				? [
						act('tune', 'Options', mode === 'tune', () => {
							mode = mode === 'tune' ? 'grid' : 'tune';
							body();
							dock();
						}),
					]
				: []),
			...(d.draw || d.sketch
				? [act('draw', 'Draw', false, () => (d.sketch ? d.sketch() : K.draw(cur.slot.ink)))]
				: []),
		);
	}
	function body(keep) {
		if (!keep) under.leave();
		const B = $('body');
		const y = B.scrollTop;
		const d = dockOf();
		sync = [];
		let out;
		const top = t =>
			el(
				'div',
				{ class: 'subhead' },
				h3(t),
				el('button', {
					class: 'hot',
					textContent: 'Done',
					onclick: () => {
						mode = 'grid';
						body();
						dock();
					},
				}),
			);
		if (mode === 'colour' && d) {
			col = Math.min(col, d.cols.length - 1);
			out = page(sides(cur.slot), ...colourSheet(d));
		} else if (mode === 'tune' && cur.slot && d)
			out = page(sides(cur.slot), top(cur.slot.styles[at(S.cfg, cur.slot.id).s][0]), options(cur.slot));
		else {
			mode = 'grid';
			out = cur.slot
				? page(
						cur.slots.length > 1 && switcher(cur),
						K.shape && shapeWide(),
						['fringe', 'sidelocks', 'backhair'].includes(cur.slot.id) && hairWide(),
						sides(cur.slot),
						grid(cur.slot),
					)
				: cur.make();
		}
		B.replaceChildren(out);
		B.scrollTop = keep ? y : 0;
	}
	function draw(keep) {
		for (const b of $('tabs').children) b.setAttribute('aria-selected', b.id === 't-' + S.tab);
		const L = pages(S.tab);
		cur = L.find(p => p.id === S.panel[S.tab] && !p.act) || L[0];
		if (!cur) return;
		S.panel[S.tab] = cur.id;
		SK.at(cur.id);
		if (!keep) {
			mode = 'grid';
			side = {};
		}
		strip();
		body(keep);
		dock();
		if (!keep) {
			const b = $('slots').children[L.indexOf(cur)];
			const s = $('slots');
			if (b && s.scrollWidth > s.clientWidth)
				s.scrollLeft = b.offsetLeft - s.clientWidth / 2 + b.offsetWidth / 2;
			aim();
		}
	}
	function aim() {
		view.zone = cur.zone;
		view.gz = 1;
		view.py = 0;
		view.gp = 0.05;
		const g = cur.rear ? Math.PI + 0.5 : 0.32;
		view.gy = g + Math.round((view.yaw - g) / (Math.PI * 2)) * Math.PI * 2;
		K.shot?.(cur, S.tab); /* every page has its own angle, see show.js */
	}
	// Opens the page a slot or feature lives on
	function open(tab, id, slot) {
		S.tab = tab;
		S.panel[tab] = id;
		if (slot) {
			const p = pagesOf(tab).find(q => q.id === id);
			if (p) S.sub[id] = Math.max(0, p.slots.indexOf(slot));
		}
		draw();
	}
	const openSlot = slot => {
		const h = homeOf(slot);
		if (h) open(h[0], h[1].id, slot);
	};

	const sureTaps = box => {
		let p = null;
		let own = false;
		box.addEventListener(
			'pointerdown',
			e => {
				const b = e.target.closest('button');
				p = b ? { b, x: e.clientX, y: e.clientY, top: box.scrollTop } : null;
			},
			true,
		);
		box.addEventListener(
			'pointercancel',
			() => {
				p = null;
			},
			true,
		);
		box.addEventListener('focusin', () => {
			if (p && Math.abs(box.scrollTop - p.top) > 1) box.scrollTop = p.top;
		});
		box.addEventListener(
			'click',
			e => {
				if (own || !p || e.detail === 0) return;
				const q = p;
				p = null;
				if (e.target.closest('button') === q.b || !q.b.isConnected) return;
				e.stopImmediatePropagation();
				e.preventDefault();
				if (Math.hypot(e.clientX - q.x, e.clientY - q.y) > 24) return;
				box.scrollTop = q.top;
				own = true;
				q.b.click();
				own = false;
			},
			true,
		);
	};
	for (const i of ['body', 'slots', 'tabs', 'dock']) sureTaps($(i));
	// The list only changes size when the handle is pressed. It must never move while a finger is on it
	const low = v => {
		document.documentElement.classList.toggle('low', v);
		const g = $('grow');
		if (g) {
			g.setAttribute('aria-pressed', v);
			g.setAttribute('aria-label', v ? 'Show more of the character' : 'Show more options');
		}
		write('oc-tall', v);
		K.view && dispatchEvent(new Event('resize'));
	};
	low(!!read('oc-tall', false));
	if ($('grow')) $('grow').onclick = () => low(!document.documentElement.classList.contains('low'));
	for (const [id, t] of TABS) {
		const b = el('button', {
			id: 't-' + id,
			role: 'tab',
			onclick: () => {
				S.tab = id;
				draw();
			},
		});
		b.innerHTML = icon(id);
		b.append(el('span', { textContent: t }));
		$('tabs').append(b);
	}
	const colour = () => {
		if (mode === 'colour') mode = 'grid';
		else {
			mode = 'colour';
			col = 0;
			how = 'one';
		}
		body();
		dock();
	};
	return {
		feature,
		colour,
		draw,
		strip,
		dock,
		tabsFor,
		used,
		PALETTE,
		open,
		openSlot,
		choose,
		pic,
		svg,
		tile,
		tiles,
		thumb,
		choices,
		range,
		fine,
		chips,
		fav,
		seen,
		dressIn,
		get cur() {
			return cur;
		},
		get mode() {
			return mode;
		},
	};
}
