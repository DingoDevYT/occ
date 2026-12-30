// Finished haircuts: one tap sets every layer, the extras and, for the looks, all hair colours
import { SLOTS } from './catalog.js';
import { SETS } from '../z/hairstyles.js';
const LAYER = { front: 'fringe', sides: 'sidelocks', back: 'backhair' };
const HX = ['hx1', 'hx2', 'hx3'];
const slot = id => SLOTS.find(s => s.id === id);
const cap = t => t[0].toUpperCase() + t.slice(1);
export const CUTS = Object.fromEntries(
	Object.entries(SETS || {}).sort((a, b) => (b[1].look || 0) - (a[1].look || 0)),
);
export const cutTags = k => [...(CUTS[k].look ? [] : ['No colours']), ...(CUTS[k].tags || []).map(cap)];
// Options go back to their starting values first, so nothing of the old hair stays behind
const wear = (c, id, [s, o] = ['none'], own) => {
	const S = slot(id);
	if (!S || !c[id]) return;
	delete c[id].R;
	c[id].s = S.styles[s] ? s : 'none';
	c[id].o = { ...S.def.o };
	for (const k in o || {}) if (k in c[id].o) c[id].o[k] = o[k];
	if (own) {
		c[id].o.own = 1;
		c[id].c[0] = own;
	}
};
export function cut(c, k) {
	const q = CUTS[k];
	const C = q.c;
	c.hair.s = 'none';
	for (const l in LAYER) wear(c, LAYER[l], q[l], l === 'front' && C?.[4]);
	HX.forEach((id, i) => wear(c, id, q.extra?.[i], C?.[5]));
	if (!C) return;
	const S = slot('hair');
	c.hair.c = [C[0], C[1] || C[0], C[2] || C[1] || C[0], C[3] || C[1] || C[0], q.c2 || S.def.c[4]].slice(
		0,
		S.def.c.length,
	);
	c.hair.o = { ...c.hair.o, tips: 0, two: 'none', streak: 0, streaks: 1, inner: C[3] ? 1 : 0, at: 0.2 };
	for (const o of ['tips', 'two', 'at2', 'streak', 'streaks', 'at', 'inner'])
		if (q[o] !== undefined && S.opts.some(p => p.k === o)) c.hair.o[o] = q[o];
}
export const cutOn = (c, k) => {
	const q = CUTS[k];
	return (
		c.hair.s === 'none' &&
		Object.keys(LAYER).every(l => c[LAYER[l]].s === (q[l]?.[0] || 'none')) &&
		HX.every((id, i) => c[id].s === (q.extra?.[i]?.[0] || 'none')) &&
		(!q.c || c.hair.c[0] === q.c[0])
	);
};
