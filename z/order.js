// The one order of everything a figure wears, from the skin outwards
export const ORDER = [
	{ rank: 0, name: 'skin and undersuit', keys: ['body'], kind: 'soft' },
	{ rank: 1, name: 'socks, tights, stockings', keys: ['socks', 'tights', 'legwear'], kind: 'soft' },
	{ rank: 2, name: 'trousers, shorts, skirts', keys: ['legs'], kind: 'soft' },
	{ rank: 3, name: 'shoes, warmers, greaves', keys: ['shoes', 'warmers'], kind: 'solid' }, // wide trousers fall over them, narrow ones go in
	{ rank: 4, name: 'tops and dresses', keys: ['top', 'sleeves'], kind: 'soft' },
	{ rank: 5, name: 'belts', keys: ['belt'], kind: 'strap' }, // on the top, under the jacket
	{ rank: 6, name: 'jackets and coats', keys: ['outer'], kind: 'soft' }, // the hood of a top comes out over them
	{
		rank: 7,
		name: 'harness, armour, plates, shoulder pieces, tabard, bib',
		keys: [
			'harness',
			'armour',
			'chestplate',
			'work',
			'tech',
			'folk',
			'armplate',
			'bracers',
			'shoulders',
			'shoulderplate',
		],
		kind: 'solid',
	}, // press collar and lapels of the coat flat
	{
		rank: 8,
		name: 'waist pieces: tied jacket, sash, apron, waist plate',
		keys: ['waistlay', 'apron', 'waistplate', 'legstrap'],
		kind: 'soft',
	}, // start below the belt
	{
		rank: 8.5,
		name: 'over the skirt: chains, hanging straps, keys',
		keys: ['overskirt', 'overskirt2'],
		kind: 'strap',
	}, // on apron, skirt, coat, whatever is outermost
	{ rank: 9, name: 'capes', keys: ['cape'], kind: 'soft' },
	{ rank: 10, name: 'straps of bags and of things on the back', keys: [], kind: 'strap' }, // over the cape and pressing it in
	{
		rank: 11,
		name: 'bags and things on the back, wings',
		keys: ['back', 'backpiece', 'wings'],
		kind: 'solid',
	},
	{ rank: 12, name: 'scarf, tie, collar pieces', keys: ['neck', 'necklace'], kind: 'soft' }, // the roll lies on the collar of coat and cape. In detail: NECK below
	{ rank: 13, name: 'hair', keys: ['hair'], kind: 'soft' },
	{ rank: 14, name: 'hats and hoods that are up', keys: ['hat', 'mask', 'glasses'], kind: 'solid' },
];
export const NECK = [
	// rank 12 in detail, from the skin outwards. z/neck.js lays these
	'choker, bell and spiked collar: on the skin or a close tall collar, under every turned-down collar and hood',
	'tie, bow, cravat: on the shirt, under the jacket',
	'chains, lanyard, medal, bandana, goggles: on the top. Under an open jacket, on a closed one. Always under a lowered hood and a turned-down collar, and out again in front',
	'collar of feathers or leaves: on top and jacket, under the collar of a shirt, under cape and scarf',
	'collar of the cape: outside the collar of the jacket',
	'headphones: on the outermost collar or lowered hood, cups on the collarbones',
	'fur ruff and ruffled collar (ruffle): outside the collars of top and jacket, under the collar of a cape (like tie, cravat and choker). The collar of a cape is left out where a ruffle lies',
	'scarf, cowl, fur collar, fur shawl: on all collars, the cape too, with the ends on the front of the cape. Only a raised hood or a stand collar taller than the roll goes outside',
	'long hair and beard: outside all of it. A raised hood closes over everything',
];
const RANK = new Map(ORDER.flatMap(o => o.keys.map(k => [k, o])));
export const orderOf = key => RANK.get(key) || null;

export const place = key => {
	const o = RANK.get(key);
	return o ? o.rank + o.keys.indexOf(key) / 100 : -1;
};

// A piece that gives way moves or is pressed by at most this much (metres, for a figure of 1.5 m)
export const MOST = 0.04;

// Two pieces that want the same place
export const SAME = {
	back: 'The pack stays in the middle, close to the back. A slim thing (guitar, sheath, quiver, scroll) lies on the outside of the pack. Wings come out left and right of whatever is there.',
	shoulder: 'Two straps lie side by side, the thinner one towards the neck. Never one inside the other.',
	waist:
		'The belt stays at the waist, the waist piece starts just below it and the knot of a tied jacket lies over the belt. A belt whose own switch says over the jacket (o.over) lies above jacket and knot.',
	hip: 'Bag, pouch, holster and knot take one hip each; the second one goes to the other side.',
	neck: 'The scarf lies outside. Its loose ends go to the front as soon as a cape, a pack or loose long hair is behind.',
	cape: 'Things on the back are worn over the cape, with every cape, and press it in. Nothing is hidden and nothing is half inside. Later: a switch on things on the back, under the cape (o.under), which hides the thing completely and lets the cape bulge softly over it.',
	tail: 'It comes out at its root under the hem of a short jacket. Skirts and coats are lifted there, a cape parts.',
};

const LOOSE =
	/^(verylong|straight|wavy|drift|hime|boxbraids|jelly|mane|bigcurls|cornrowslong|wolf|locs|tentacles|pixellong|layered|beastmane|mullet)$/;
export const looseHair = C => C?.hair?.s === 'long' || LOOSE.test(C?.backhair?.s || '');
const on = (C, k) => !!C?.[k] && C[k].s !== 'none';
// What an outfit as a whole decides for single pieces. C: the character as saved
export const rules = C => ({
	scarfFront:
		on(C, 'cape') ||
		on(C, 'backpiece') ||
		on(C, 'wings') ||
		/^(backpack|mini|hiking|bow|nape)$/.test(C?.back?.s || '') ||
		looseHair(C),
});
