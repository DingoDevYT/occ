// Saving and sharing. A character is a short text code; saves live in this browser and, when signed in, in the page's database
import { clean, DEFAULT, clone } from './catalog.js';
const isO = v => v && typeof v === 'object' && !Array.isArray(v);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const diff = (a, d) => {
	const r = {};
	for (const k in a) {
		if (eq(a[k], d?.[k])) continue;
		r[k] = isO(a[k]) && isO(d?.[k]) ? diff(a[k], d[k]) : a[k];
	}
	return r;
};
const b64 = u => {
	let s = '';
	for (const c of u) s += String.fromCharCode(c);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u, S) =>
	new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer());
export async function encode(cfg) {
	return (
		'OC3.' +
		b64(
			await pipe(
				new TextEncoder().encode(JSON.stringify(diff(cfg, DEFAULT))),
				new CompressionStream('deflate-raw'),
			),
		)
	);
}
export async function decode(text) {
	const s = String(text);
	const all = [s, s.replace(/\s+/g, '')].map(q => /OC([013])\.([\w-]+)/.exec(q)).filter(Boolean);
	if (!all.length) throw new Error('That is not a character code. A code starts with OC3.');

	for (const m of all) {
		let o;
		try {
			let u = un64(m[2]);
			if (m[1] !== '0') u = await pipe(u, new DecompressionStream('deflate-raw'));
			if (u.length > 8e6) throw 0;
			o = JSON.parse(new TextDecoder().decode(u));
		} catch {
			continue;
		}
		return m[1] === '3' ? clean(o) : older(o);
	}
	throw new Error('That code is incomplete. Copy the whole code and try again.');
}

export function older(o) {
	const c = clone(DEFAULT);
	const q = isO(o) ? o : {};
	const at = (k, i) => q[k]?.c?.[i];
	c.name = q.name || c.name;
	if (at('skin', 0)) c.skin.c = [at('skin', 0)];
	if (at('hair', 0)) {
		c.hair.c[0] = at('hair', 0);
		c.hair.c[1] = at('hair', 1) || at('hair', 0);
	}
	if (at('eyes', 0)) c.eyes.c[0] = at('eyes', 0);
	if (at('top', 0)) {
		c.top.c[0] = at('top', 0);
		c.top.c[1] = at('top', 1) || at('top', 0);
	}
	if (at('pants', 0)) c.legs.c[0] = at('pants', 0);
	if (at('shoes', 0)) c.shoes.c[0] = at('shoes', 0);
	return clean(c);
}
const KEY = 'oc-workshop-1';
const DRAFT = 'oc-workshop-draft-3';
const get = (k, d) => {
	try {
		return JSON.parse(localStorage.getItem(k)) ?? d;
	} catch {
		return d;
	}
};
const put = (k, v) => {
	try {
		localStorage.setItem(k, JSON.stringify(v));
		return true;
	} catch {
		return false;
	}
};
const list = () => {
	const l = get(KEY, []);
	return Array.isArray(l) ? l.filter(q => q && typeof q.code === 'string') : [];
};
export const store = {
	mine: list(),
	onchange: () => {},
	draft: () => get(DRAFT, null),
	saveDraft: c => put(DRAFT, c),
	// read again before each change: another tab may have saved in the meantime
	async save(id, name, code) {
		this.mine = list();
		const entry = {
			id: id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
			name,
			code,
			t: Date.now(),
		};
		const i = this.mine.findIndex(q => q.id === entry.id);
		const old = this.mine[i];
		if (i < 0) this.mine.unshift(entry);
		else this.mine[i] = entry;
		const ok = put(KEY, this.mine);
		if (!ok)
			this.mine = old ? this.mine.map(q => (q === entry ? old : q)) : this.mine.filter(q => q !== entry);
		this.onchange();
		return { id: entry.id, ok };
	},
	async remove(id) {
		this.mine = list().filter(q => q.id !== id);
		put(KEY, this.mine);
		this.onchange();
	},
};
