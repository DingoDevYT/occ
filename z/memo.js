// Building a character is a line of steps: the body, then shoes, trousers, tops and so on, each made to fit what is already there
export const memory = {
	on: true,
	hits: 0,
	made: 0,
	bytes: 0,
	max: (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches ? 28 : 72) * 1048576,
};
const roots = new Map();
let stamp = 0;
// Reading C.shape.head notes only that one slider; copying all of C.shape notes every slider
const inner = (o, name, seen) =>
	new Proxy(o, {
		get: (t, k) => {
			if (typeof k === 'string') seen.add(name + '.' + k);
			return t[k];
		},
		ownKeys: t => {
			seen.add(name);
			return Reflect.ownKeys(t);
		},
	});
export const watch = (C, seen) =>
	new Proxy(C, {
		get: (t, k) => {
			if ((k === 'shape' || k === 'face') && t[k]) return inner(t[k], k, seen);
			if (typeof k === 'string') seen.add(k);
			return t[k];
		},
	});

const text = (d, k) => {
	const own = k === d.own && d.lean;
	const id = own ? '!' + k : k;
	let v = d.memo.get(id);
	if (v === undefined) {
		const [a, b] = k.split('.');
		d.memo.set(
			id,
			(v = JSON.stringify(own ? d.lean(a, d.C[a]) : b === undefined ? d.C[a] : d.C[a]?.[b]) ?? ''),
		);
	}
	return v;
};
export const depText = d =>
	[...d.seen]
		.sort()
		.map(k => k + text(d, k))
		.join();
const same = (a, b) => {
	if (a === b) return true;
	if (!a || a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
};
const extra = o => Object.keys(o).filter(k => !/^\d+$/.test(k));
const put = (o, from, skip) => {
	for (const k of extra(o)) if (!skip?.has(k) && !(k in from)) delete o[k];
	Object.assign(o, from);
};
const OWN = new Set(['bodies', 'list', 'late', 'reads']);
const seeds = new WeakMap();
function save(st, ctx, was, hint) {
	let bytes = 0;
	const old = was?.state.at;
	const at = new Map();
	const arr = (p, k) => {
		const o = hint?.get(p)?.[k] ?? (old ? old.get(p) : seeds.get(p.idx))?.[k];
		if (same(o, p[k])) return o;
		bytes += p[k].byteLength || 0;
		return p[k].slice();
	};
	for (const p of st.list) {
		const f = { ...p, pos: arr(p, 'pos'), nor: arr(p, 'nor') };
		at.set(p, f);
		if (!old && !seeds.has(p.idx)) seeds.set(p.idx, f);
	}
	return {
		bytes,
		state: {
			at,
			props: Object.fromEntries(extra(st.list).map(k => [k, st.list[k]])),
			J0: { ...st.J0 },
			par: { ...st.par },
			springs: st.springs.slice(),
			inHead: new Set(st.inHead),
			free: new Map(st.free),
			wait: st.wait.slice(),
			shod: st.shod,
			ctx: Object.fromEntries(
				Object.keys(ctx)
					.filter(k => !OWN.has(k))
					.map(k => [k, ctx[k]]),
			),
		},
	};
}
// The parts keep their identity, because some makers hold on to one and change it later
function load(node, st, ctx, swap) {
	const s = node.state;
	const L = st.list;
	L.length = 0;
	for (const [p, f] of s.at) {
		put(p, f);
		p.pos = f.pos.slice();
		p.nor = f.nor.slice();
		p.part = swap.get(f.part) || f.part;
		L.push(p);
	}
	put(L, s.props);
	st.J0 = { ...s.J0 };
	st.par = { ...s.par };
	st.springs = s.springs.slice();
	st.inHead = new Set(s.inHead);
	st.free = new Map(s.free);
	st.wait = s.wait.map(w => ({ ...w, q: swap.get(w.q) || w.q }));
	st.shod = s.shod;
	put(ctx, s.ctx, OWN);
}
const drop = n => {
	memory.bytes -= n.bytes;
	for (const c of n.next) drop(c);
};
const leaf = () => {
	let best = null;
	const go = (n, up) => {
		if (!n.next.length && (!best || n.stamp < best[0].stamp)) best = [n, up];
		for (const c of n.next) go(c, n);
	};
	for (const [k, n] of roots) go(n, k);
	return best;
};
function trim(keep) {
	while (memory.bytes > memory.max) {
		const b = leaf();
		if (!b || b[0] === keep) break;
		const [n, up] = b;
		drop(n);
		if (typeof up === 'string') roots.delete(up);
		else up.next.splice(up.next.indexOf(n), 1);
	}
}
export const breathe = (() => {
	let last = 0;
	const wait = [];
	let ch = null;
	return async (ms = 16) => {
		const t = performance.now();
		if (t - last > 200) last = t;
		if (t - last < ms) return;
		if (typeof MessageChannel === 'undefined') return;
		if (!ch) {
			ch = new MessageChannel();
			ch.port1.onmessage = () => wait.shift()?.();
		}
		await new Promise(r => {
			wait.push(r);
			ch.port2.postMessage(0);
		});
		last = performance.now();
	};
})();

const HEAD = /^(g(mane|hat|clips|glasses|mask|rings|ears|horns)|x(?!limbs).*)(#\d+)?$/;
const FEEL = /^g(ears|horns|tail|wings|extras)(#\d+)?$/;
const KIT = /^(kit|muzzle|nose|snout|beak\w*|bill|wholehead)$/;
const SEES = {
	head: f => f.space === 'head' || f.key === 'body' || f.kind === 'hair',
	worn: f => f.space !== 'head' && f.kind !== 'hair',
	feel: () => false,
};
const loose = new Map();

const thin = () => {
	let n = 0;
	for (const l of loose.values()) n += l.length;
	for (const most = memory.max < 4e7 ? 80 : 240; n > most; n--) {
		let old = null;
		let of;
		for (const [k, l] of loose)
			for (const e of l)
				if (!old || e.used < old.used) {
					old = e;
					of = k;
				}
		const l = loose.get(of);
		l.splice(l.indexOf(old), 1);
		if (!l.length) loose.delete(of);
	}
};
const way = (n, cfg, gear) =>
	FEEL.test(n) && (!/ears|horns/.test(n) || (!cfg.headform && !gear.some(q => q.surface || KIT.test(q.key))))
		? 'feel'
		: HEAD.test(n)
			? 'head'
			: n[0] === 'g'
				? 'worn'
				: '';
const only = (o, skip) =>
	Object.keys(o)
		.filter(k => !skip.has(k))
		.sort()
		.map(k => o[k]);
const view = (how, s) => [
	s.shod,
	...[...s.at.values()].filter(SEES[how]).flatMap(f => [f.pos, f.nor, f.idx, f.morphs]),
	...(how === 'head'
		? [
				...Object.keys(s.props)
					.sort()
					.map(k => s.props[k]),
				...only(s.ctx, OWN),
			]
		: []),
];
const alike = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const more = (a, b) => {
	const o = {};
	for (const k in b) if (a[k] !== b[k]) o[k] = b[k];
	return o;
};
// What a step did, or null if it touched something it should not
function change(a, b, how) {
	if (
		a.wait.length !== b.wait.length ||
		(how !== 'head' && Object.keys({ ...more(a.props, b.props), ...more(a.ctx, b.ctx) }).length)
	)
		return null;
	const changed = [];
	const added = [];
	let i = 0;
	for (const [p, f] of a.at) {
		const g = b.at.get(p);
		const see = SEES[how](f);
		if (!g) return null;
		const d = more(f, g);
		delete d.part;
		if (Object.keys(d).length || Object.keys(f).some(k => !(k in g))) {
			if (!see) return null;
			changed.push([i, d]);
		}
		if (see) i++;
	}
	for (const [p, g] of b.at) if (!a.at.has(p)) added.push(g);
	if (how === 'worn' && added.some(g => g.space === 'head')) return null;
	return {
		changed,
		added,
		props: b.props,
		ctx: b.ctx,
		newProps: more(a.props, b.props),
		J0: more(a.J0, b.J0),
		par: more(a.par, b.par),
		springs: b.springs.slice(a.springs.length),
		inHead: [...b.inHead].filter(k => !a.inHead.has(k)),
		free: [...b.free].filter(([k]) => !a.free.has(k)),
		shod: b.shod,
	};
}
function redo(d, how, q, st, ctx) {
	const hint = new Map();
	const L = st.list;
	const own = (p, f) => {
		if (f.pos) p.pos = f.pos.slice();
		if (f.nor) p.nor = f.nor.slice();
	};
	if (d.changed.length) {
		const see = L.filter(SEES[how]);
		for (const [i, f] of d.changed) {
			const p = see[i];
			Object.assign(p, f);
			own(p, f);
			hint.set(p, f);
		}
	}
	for (const f of d.added) {
		const p = { ...f, part: q };
		own(p, f);
		L.push(p);
		hint.set(p, f);
	}
	if (how === 'head') {
		put(L, d.props);
		put(ctx, d.ctx, OWN);
	}
	Object.assign(st.J0, d.J0);
	Object.assign(st.par, d.par);
	st.springs.push(...d.springs);
	for (const k of d.inHead) st.inHead.add(k);
	for (const [k, v] of d.free) st.free.set(k, v);
	st.shod = d.shod;
	return hint;
}
// cfg.steps: { root, extra } texts from toHero
export async function walk({ cfg, gear, parts, st, ctx, base, one }) {
	const key = memory.on && cfg.steps;
	const swap = new Map();
	const name = q => (q.dep ? 'g' : 'x') + q.key + (q.nth ? '#' + q.nth : '');
	const deps = q => (q.dep ? [...q.dep.seen].map(k => [k, text(q.dep, k)]) : [['', cfg.steps.extra]]);
	const fits = (e, q) =>
		e.name === name(q) &&
		!!e.q.dep === !!q.dep &&
		e.deps.every(([k, v]) => (q.dep ? text(q.dep, k) : cfg.steps.extra) === v);
	const keep = (up, q, hint) => {
		const { bytes, state } = save(st, ctx, up, hint);
		const n = {
			q,
			name: q && name(q),
			deps: q ? deps(q) : [],
			next: [],
			stamp: ++stamp,
			bytes,
			state,
			parts,
		};
		memory.bytes += bytes;
		if (up) up.next.push(n);
		else roots.set(key.root, n);
		trim(n);
		return n;
	};
	let node = key ? roots.get(key.root) : null;
	let live = !node;
	if (node) {
		node.stamp = ++stamp;
		node.parts.forEach((p, i) => swap.set(p, parts[i]));
	} else {
		st.list.length = 0;
		put(st.list, {});
		put(ctx, { late: 0, seat: null }, OWN);
		base();
		if (key) node = keep(null);
	}
	for (let k = 0; ; k++) {
		const w =
			k < gear.length ? { q: gear[k], fn: null } : (live ? st.wait : node.state.wait)[k - gear.length];
		if (!w) break;
		const q = live ? w.q : swap.get(w.q) || w.q;
		const hit = key && node.next.find(e => fits(e, q));
		if (hit) {
			memory.hits++;
			swap.set(hit.q, q);
			node = hit;
			hit.stamp = ++stamp;
			live = false;
			continue;
		}
		if (!live) {
			load(node, st, ctx, swap);
			live = true;
		}
		const t0 = memory.log && performance.now();
		const n = name(q);
		const how = key && !w.fn && k < gear.length && way(n, cfg, gear);
		const up = node;
		ctx.late = k >= gear.length ? 1 : 0;
		if (how) {
			const v = view(how, up.state);
			const e = loose
				.get(n)
				?.find(e => e.how === how && fits(e, q) && alike(e.view, v) && e.reads.every(([f, r]) => f() === r));
			if (e) {
				e.used = ++stamp;
				memory.moved = (memory.moved || 0) + 1;
				node = keep(up, q, redo(e.did, how, q, st, ctx));
				continue;
			}
		}
		memory.made++;
		ctx.reads = [];
		one(q, w.fn);
		const t1 = t0 && performance.now();
		if (key) node = keep(node, q);
		if (how) {
			const did = change(up.state, node.state, how);
			if (did) {
				const l = loose.get(n) || [];
				l.unshift({
					name: n,
					q,
					deps: node.deps,
					how,
					view: view(how, up.state),
					reads: ctx.reads,
					did,
					used: ++stamp,
				});
				l.length = Math.min(l.length, 4);
				loose.set(n, l);
				thin();
			}
		}
		if (t0) memory.log.push([name(q), Math.round(t1 - t0), Math.round(performance.now() - t1)]);
		await breathe();
	}
	if (!live) load(node, st, ctx, swap);
	return key ? node.state.at : null;
}
let line = Promise.resolve(); // one character at a time: makers share the list they build into
export const inLine = fn => {
	const r = line.then(fn, fn);
	line = r.catch(() => {});
	return r;
};
