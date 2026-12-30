// Left and right different
const { abs } = Math;
const copy = o => JSON.parse(JSON.stringify(o));
const isO = v => v && typeof v === 'object' && !Array.isArray(v);
export const isPair = (s, k) => !!s?.pair && (s.pair === 1 || s.pair.includes(k)); // some slots hold pairs only in some styles
// 'shoesR' is the right shoe, wherever a slot is named: colours that shine (C.fx), looks, meshes
export const entry = (C, key) => C[key] || (/^[a-z0-9]+R$/.test(key) ? C[key.slice(0, -1)]?.R : undefined);
const bare = (c, side) => {
	const r = { s: c.s, c: [...c.c], o: { ...c.o } };
	if (side) r.o.side = side;
	else delete r.o.side;
	return r;
};
const fxOf = (C, key) =>
	Object.fromEntries(
		Object.entries(C.fx || {})
			.filter(([k]) => k.split('.')[0] === key)
			.map(([k, v]) => [k.split('.')[1], v]),
	);
const setFx = (C, key, F) => {
	if (!C.fx && !Object.keys(F).length) return;
	const all = (C.fx ||= {});
	for (const k of Object.keys(all)) if (k.split('.')[0] === key) delete all[k];
	for (const i in F) all[key + '.' + i] = copy(F[i]);
	if (!Object.keys(all).length) delete C.fx;
};
// What one side wears, to read. sd: 'L' | 'R' | '' (both)
export function worn(C, id, sd) {
	const c = C[id];
	if (!sd || !c || c.s === 'none') return c;
	if (sd === 'R' && c.R) return c.R;
	return c.R || c.o.side !== (sd === 'R' ? 'left' : 'right') ? c : { ...c, s: 'none' };
}
// The entry that belongs to one side alone, to write in
function apart(C, id, sd) {
	const c = C[id];
	if (c.R) return sd === 'R' ? c.R : c;
	const one = c.o.side;
	const me = sd === 'R' ? 'right' : 'left';
	if (one === me) return c;
	c.R = bare(c);
	setFx(C, id + 'R', fxOf(C, id));
	c.o.side = 'both';
	if (one === 'left') c.R.s = 'none';
	if (one === 'right') c.s = 'none';
	return sd === 'R' ? c.R : c;
}

export function handle(C, id, sd) {
	if (!sd || !C[id]) return C[id];
	const live = path => {
		let q = worn(C, id, sd);
		for (const k of path) q = q?.[k];
		return q;
	};
	const wrap = path =>
		new Proxy(live(path), {
			get: (t, k) => {
				const v = live(path)?.[k];
				return isO(v) || Array.isArray(v) ? wrap([...path, k]) : v;
			},
			set: (t, k, v) => {
				let q = apart(C, id, sd);
				for (const p of path) q = q[p];
				q[k] = v;
				return true;
			},
			has: (t, k) => k in (live(path) || {}),
		});
	return wrap([]);
}
// Back to one entry where two are not needed. Run after every change and on everything that comes in
export function tidy(C, slots) {
	for (const s of slots) {
		if (!s.pair) continue;
		const c = C[s.id];
		const key = s.id + 'R';
		if (!c) continue;
		if (!c.R && C.fx && c.s !== 'none' && Object.keys(fxOf(C, key)).length) {
			const mine = fxOf(C, key);
			const left = fxOf(C, s.id);
			c.R = bare(c);
			setFx(C, key, { ...left, ...mine });
		}
		if (!c.R) {
			setFx(C, key, {});
			continue;
		}
		const R = c.R;
		if (!isPair(s, R.s)) R.s = 'none';
		if (c.s !== 'none' && !isPair(s, c.s)) {
			delete c.R;
			setFx(C, key, {});
			continue;
		}
		if (c.s === 'none') {
			const F = fxOf(C, key);
			if (R.s !== 'none') {
				Object.assign(c, bare(R, 'right'));
				setFx(C, s.id, F);
			}
			delete c.R;
			setFx(C, key, {});
			continue;
		}
		if (R.s === 'none') {
			c.o.side = 'left';
			delete c.R;
			setFx(C, key, {});
			continue;
		}
		if (
			JSON.stringify(bare(c)) === JSON.stringify(bare(R)) &&
			JSON.stringify(fxOf(C, s.id)) === JSON.stringify(fxOf(C, key))
		) {
			c.o.side = 'both';
			delete c.R;
			setFx(C, key, {});
		}
	}
	return C;
}
// Both sides wear what one of them wears
export function alike(C, id, sd) {
	const c = C[id];
	const q = bare(worn(C, id, sd));
	const F = sd === 'R' && c.R ? fxOf(C, id + 'R') : fxOf(C, id);
	if (q.s === 'none') {
		q.s = c.s;
	}
	Object.assign(c, q, { o: { ...q.o, side: 'both' } });
	delete c.R;
	setFx(C, id, F);
	setFx(C, id + 'R', {});
}
// The switch as it stands without anybody having touched it
export const stands = c =>
	!c || c.s === 'none' ? '' : c.R || c.o?.side === 'left' ? 'L' : c.o?.side === 'right' ? 'R' : '';
// A maker that only knows pairs: of what it made, this keeps what hangs on the joints of one side
export function oneSide(p, sd) {
	if (!p) return p;
	if (typeof p.later === 'function') {
		const f = p.later;
		const g = () => [].concat(f() || []).map(q => oneSide(q, sd));
		return { ...p, later: g };
	}
	if (!p.n || !p.idx) return p;
	const side = p.ids.map(n => (/(^|_)L_/.test(n) ? 1 : /(^|_)R_/.test(n) ? -1 : 0));
	const of = v => {
		let l = 0;
		for (let e = v * 4; e < v * 4 + 4; e++) l += side[p.si[e]] * p.sw[e];
		return abs(l) < 1e-6
			? p.kind === 'creature'
				? p.half !== undefined
					? v < p.half
						? 1
						: -1
					: abs(p.pos[v * 3]) > 0.002
						? Math.sign(p.pos[v * 3])
						: 0
				: 0
			: Math.sign(l);
	};
	const I = p.idx;
	const out = [];
	for (let t = 0; t < I.length; t += 3) {
		const q = of(I[t]) || of(I[t + 1]) || of(I[t + 2]) || 1;
		if (q === sd) out.push(I[t], I[t + 1], I[t + 2]);
	}
	if (sd < 0 && p.addBones?.length) {
		const N = new Map(p.addBones.map(b => [b.id, 'r-' + b.id]));
		const n = k => N.get(k) || k;
		p = {
			...p,
			addBones: p.addBones.map(b => ({ ...b, id: n(b.id), parent: n(b.parent) })),
			ids: p.ids.map(n),
			springs: (p.springs || []).map(g => ({ ...g, bones: g.bones.map(n) })),
		};
	}
	const near = f => (typeof f === 'function' ? (x, y, z, s) => (x * sd < 0 ? -1 : f(x, y, z, s)) : f);
	return {
		...p,
		idx: out,
		one: sd,
		...(p.cover ? { cover: near(p.cover) } : {}),
		...(p.hide ? { hide: near(p.hide) } : {}),
		...(p.full ? { full: near(p.full) } : {}),
	};
}
