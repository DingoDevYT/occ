// Whole faces to start from: one tap sets shape, eyes, lashes, brows, nose, mouth and cheeks, and every part can be changed afterwards
const PARTS = ['shape', 'eyes', 'lashes', 'brows', 'nose', 'mouth', 'cheeks'];
const F = (n, feat, neck = 0) => ({
	n,
	neck,
	feat: { ...Object.fromEntries(PARTS.map(p => [p, ''])), ...feat },
});
export const READYFACES = {
	// three steps of the same person, from soft to hard
	youth: F('Young', { shape: 'oval', eyes: 'almond', brows: 'straight', nose: 'straight' }),
	grown: F('Grown', { shape: 'jaw', eyes: 'level', lashes: 'lid', brows: 'low', nose: 'straight' }, 0.35),
	rugged: F(
		'Rugged',
		{ shape: 'chisel', eyes: 'level', lashes: 'lid', brows: 'thick', nose: 'strong', cheeks: 'high' },
		0.6,
	),
	gentle: F('Gentle', { shape: 'oval', eyes: 'gentle', brows: 'soft', nose: 'small', mouth: 'smile' }),
	cheerful: F('Cheerful', {
		shape: 'round',
		eyes: 'round',
		brows: 'arched',
		nose: 'button',
		mouth: 'grin',
		cheeks: 'dimples',
	}),
	sweet: F('Sweet', {
		shape: 'baby',
		eyes: 'doll',
		brows: 'short',
		nose: 'dot',
		mouth: 'small',
		cheeks: 'full',
	}),
	dreamy: F('Dreamy', { shape: 'soft', eyes: 'sleepy', brows: 'thin', nose: 'snub', mouth: 'small' }),
	cool: F('Cool', { shape: 'slim', eyes: 'narrow', brows: 'straight', nose: 'straight', mouth: 'flat' }),
	elegant: F('Elegant', {
		shape: 'long',
		eyes: 'almond',
		brows: 'arched',
		nose: 'long',
		mouth: 'thin',
		lashes: 'winged',
	}),
	fierce: F('Fierce', { shape: 'sharp', eyes: 'fierce', brows: 'angry', nose: 'straight', mouth: 'smirk' }),
	broad: F('Broad', { shape: 'widejaw', eyes: 'small', brows: 'thick', nose: 'broad' }, 0.4),
	narrow: F('Narrow', {
		shape: 'long',
		eyes: 'half',
		brows: 'thin',
		nose: 'hooked',
		mouth: 'thin',
		cheeks: 'hollow',
	}),
	jolly: F(
		'Round',
		{ shape: 'heavy', eyes: 'smile', brows: 'thick', nose: 'wide', mouth: 'smile', cheeks: 'chubby' },
		0.4,
	),
	elder: F('Older', {
		shape: 'elder',
		eyes: 'hooded',
		brows: 'bushy',
		nose: 'strong',
		mouth: 'thin',
		cheeks: 'aged',
		lashes: 'light',
	}),
	weathered: F(
		'Weathered',
		{
			shape: 'chisel',
			eyes: 'tired',
			brows: 'thick',
			nose: 'hooked',
			mouth: 'frown',
			cheeks: 'gaunt',
			lashes: 'light',
		},
		0.3,
	),
};
const NECKS = new Set(Object.values(READYFACES).map(q => q.neck));
export const faceOn = (c, k) => PARTS.every(p => (c.feat?.[p] || '') === READYFACES[k].feat[p]);
export function putFace(c, k) {
	const q = READYFACES[k];
	Object.assign(c.feat, q.feat);
	delete c.face.R;
	for (const i in c.face) c.face[i] = 0;
	c.brows = c.lashes = 1;
	for (const i of ['eyes', 'nose', 'mouth']) c.hide[i] = 0;
	if (NECKS.has(c.shape.neck || 0)) c.shape.neck = q.neck;
	return c;
} // a neck set by hand stays
// The face a new masculine character starts with
const plain = c => PARTS.every(p => !c.feat?.[p]) && Object.values(c.face || {}).every(v => !v);
export const firstFace = (c, body) => {
	if (body === 'basem' && plain(c)) putFace(c, 'grown');
	else if (body === 'base' && faceOn(c, 'grown') && Object.values(c.face).every(v => !v)) {
		for (const p of PARTS) c.feat[p] = '';
		if (c.shape.neck === READYFACES.grown.neck) c.shape.neck = 0;
	}
	return c;
};
// For Random: men mostly get a face with weight, women keep the plain one half of the time
export const anyFace = (c, r = Math.random) => {
	const any = l => l[Math.floor(r() * l.length)];
	const K = Object.keys(READYFACES);
	if (c.body === 'basem' ? r() < 0.85 : r() < 0.5) {
		const own = { ...c.face };
		putFace(c, c.body === 'basem' && r() < 0.5 ? any(['youth', 'grown', 'rugged']) : any(K));
		for (const i in own) if (i !== 'R') c.face[i] = +(own[i] * 0.4).toFixed(2);
	}
	return c;
};
