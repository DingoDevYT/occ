// One character, two figures: turns somebody into the same person as an Action or a Petit figure
import { clone, clean, of, petit } from './catalog.js';
import { KITSLOTS } from '../z/muzzle.js';
import { layFace, pageKey } from './species.js';

const KIT = KITSLOTS.map(s => s.id);
const isO = v => v && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const other = k => (k === 'petit' ? 'hoyo' : 'petit');
const HEAD = { petit: 'critter', hoyo: 'mix' };

const LIKE = {
	wolf: 'wolf',
	bear: 'bear',
	cat: 'cat',
	bigcat: 'tiger',
	fox: 'fox',
	dog: 'shiba',
	panda: 'panda',
	bull: 'cow',
	goat: 'goat',
	rabbit: 'rabbit',
	duck: 'duck',
	crow: 'crow',
	eagle: 'eagle',
	lizard: 'gecko',
	dragon: 'dragon',
	shark: 'shark',
};
// Sliders that both kinds of head have under the same name
const SHARED = ['eyes', 'high', 'gap', 'round', 'tall', 'tilt', 'droop', 'side'];
const get = (h, k) => h.o[pageKey('headform', h.s, k)];
const set = (h, k, v) => {
	const p = pageKey('headform', h.s, k);
	if (p in h.o) h.o[p] = v;
};
const lim = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)) * 100) / 100;

function plain(c, k, kind) {
	const p = petit.species[k];
	const r = clone(c);
	r.kind = kind;
	for (const id of [...KIT, 'headform', 'coat']) r[id] = clone(of(id).def);
	for (const q of ['headform', 'coat']) {
		const m = p.more[q];
		r[q].s = m.s;
		r[q].c = r[q].c.map((v, i) => m.c[i] ?? v);
		for (const [o, v] of Object.entries(m.o || {})) {
			const n = pageKey(q, m.s, o);
			if (n in r[q].o) r[q].o[n] = v;
		}
	}
	layFace(r, k, KIT);
	return clean(r);
}

function head(c, to) {
	// c is already a copy with the new kind
	const h = c.headform;
	if (h.s === 'none') return c; // a person: the same face on both
	const from = other(to);
	const k = petit.species[c.species] ? c.species : LIKE[h.s];
	if (h.s === HEAD[to]) return c;
	if (!k || h.s !== HEAD[from]) {
		if (to === 'hoyo' && h.s !== 'critter') return c;
	} // a whole tall head stays what it is on the tall figure
	const A = k ? plain(c, k, from) : null;
	const B = k ? plain(c, k, to) : null;
	const was = clone(h);
	c.headform = B ? clone(B.headform) : { ...clone(of('headform').def), s: HEAD[to] };
	const now = c.headform;
	now.c = now.c.map((v, i) => (A && same(was.c[i], A.headform.c[i]) ? v : (was.c[i] ?? v)));
	if (was.s === HEAD[from])
		for (const q of SHARED) {
			const v = +get(was, q) || 0;
			const a = A ? +get(A.headform, q) || 0 : 0;
			const b = B ? +get(B.headform, q) || 0 : 0;
			const lo = q === 'droop' || q === 'side' ? 0 : -1;
			set(now, q, lim(b + v - a, lo, 1));
		}
	// the tuft on a small head is the fur on top of a tall one, cheek fluff is cheek fur
	if (was.s === 'critter') {
		if (get(was, 'front') !== 'none') set(now, 'top', Math.max(+get(now, 'top') || 0, 0.75));
		if (get(was, 'tufts') !== 'none')
			set(now, 'cheek', lim((+get(now, 'cheek') || 0) + 0.4 * (+get(was, 'fluff') || 0), 0, 1));
		else set(now, 'cheek', 0);
	}
	if (was.s === 'mix' && B && A) {
		if (!(+get(was, 'top') || 0) && (+get(A.headform, 'top') || 0)) set(now, 'front', 'none');
		if (!(+get(was, 'cheek') || 0) && (+get(A.headform, 'cheek') || 0)) set(now, 'tufts', 'none');
	}
	if (B) {
		// muzzle, beak, nose, teeth and so on
		const bare = KIT.every(id => c[id].s === 'none');
		for (const id of KIT) {
			const mine = c[id];
			const a = A[id];
			const b = B[id];
			if (mine.s === 'none' && (a.s === 'none' || bare)) {
				c[id] = clone(b);
				if (bare && was.s === 'critter' && id === 'beak' && b.s !== 'none')
					c[id].c = c[id].c.map((v, i) => [was.c[0], was.c[1]][i] ?? v);
				continue;
			}
			if (mine.s === a.s && mine.s !== 'none') {
				if (b.s !== mine.s) {
					c[id] = clone(b);
					continue;
				}
				for (const o in mine.o)
					if (typeof mine.o[o] === 'number' && typeof b.o[o] === 'number' && typeof a.o[o] === 'number')
						mine.o[o] = lim(b.o[o] + mine.o[o] - a.o[o], -1, 1);
			}
		}
		for (const o in c.coat.o)
			if (c.coat.s === A.coat.s && same(c.coat.o[o], A.coat.o[o])) c.coat.o[o] = B.coat.o[o];
	}
	return c;
}

// Three versions of one thing: what was given, what it is now, and what it had been
const back = (gave, now, was, turned) => {
	if (same(gave, now)) return was;
	if (isO(gave) && isO(now) && isO(was)) {
		const r = {};
		for (const k of new Set([...Object.keys(was), ...Object.keys(turned || now)])) {
			const v = back(gave[k], now[k], was[k], turned?.[k]);
			if (v !== undefined) r[k] = v;
		}
		return r;
	}
	if (
		Array.isArray(gave) &&
		Array.isArray(now) &&
		Array.isArray(was) &&
		gave.length === now.length &&
		was.length === now.length &&
		Array.isArray(turned)
	)
		return now.map((v, i) => (same(gave[i], v) ? was[i] : (turned[i] ?? v)));
	return turned === undefined ? now : turned;
};

// memo: what twin() handed out last time, so that there and back again loses nothing
export function twin(cfg, to, memo) {
	if (cfg.kind === to) return { cfg, memo };
	let r = clone(cfg);
	r.kind = to;
	r = clean(head(r, to));
	if (memo?.kind === to && memo.gave.kind === cfg.kind) {
		r = clone(back(memo.gave, cfg, memo.was, r));
		r.kind = to;
		r = clean(r);
	}
	return { cfg: r, memo: { kind: cfg.kind, was: clone(cfg), gave: clone(r) } };
}
