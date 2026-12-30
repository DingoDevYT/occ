import * as THREE from 'three';
// Which styles each slot offers and how they are put together from the engine's pieces
import { H } from '../z/avatar.js';
import { rules } from '../z/order.js';
import { GEAR, DESIGN, PATTERNS, WEARFN } from '../z/gear.js';
import { LEGPATS, LEGWHERE, legCode, legPic } from '../z/legpat.js';
import { WEAR, hungJacket } from '../z/wear.js';
import { MECH, PANELS } from '../z/mech.js';
import { TRIM } from '../z/trim.js';
import { FOOTWEAR2 } from '../z/footwear2.js';
import { KITSLOTS } from '../z/muzzle.js';
import { TRINKETS } from '../z/trinkets.js';
import { OUTFITS2 } from '../z/outfits2.js';
import { COVERS, jacketCape } from '../z/covers.js';
import { isTier } from '../z/panels.js';
import { hemRuffle, HEMS } from '../z/ruffle.js';
import { FEATURES, EYENUM } from '../z/features.js';
import { CREATURE, COAT, COATS } from '../z/creature.js';
import { COATS_FUR } from '../z/fur.js';
import { HEADFORMS } from '../z/heads.js';
import { surfaceOf as critterSurface } from '../z/critter.js';
import { HAIR, mane } from '../z/hair.js';
import '../z/strands.js';
import { SHAPES, shapeHead, surfaceOf, measure as headSize } from '../z/shapes.js';
import { SCREENS, EYES as LITEYES, MOUTHS as LITMOUTHS, LIVEFN, liveGLSL } from '../z/live.js';
import { CREATURE2, COATS2, NAMES2, COLOURS2, NAMESH, COLOURSH } from '../z/creature2.js';
import '../z/owntail.js';
import '../z/ownhorn.js';
import '../z/ownear.js';
import { printOpts, inked } from './prints.js';
import { GLASS } from '../z/shade.js';
import { makeOwnHat, pressOf, STARTS, REST } from '../z/ownhat.js';
import { DRAW, stampPic, area, inkGLSL } from '../z/ink.js';
import { detailMap, detailLook, FABRICS, LEVELS, TRIMS, WEARS, STUDS } from '../z/detail.js';
import { slot, of, rng, tog, pick, txt, ready, X, SLOTS, petit } from './catalog.js';
import { BUILD, cached, slider, KITREAD } from './config.js';
import { tone, mix } from './colour.js';
import { PERSONA } from '../z/life.js';
import { MARKS, PUPILS, EYESTYLES, SHINES, HEADWEAR, frame as headFrame } from '../z/face.js';
import { HEADWEAR2 } from '../z/headwear2.js';
const gear = (id, make) => {
	BUILD[id] = (c, J, C) => ({
		gear: [{ key: id, make: j => make(c, j, C) }],
		look: {
			[id]: {
				dye: c.c.length > 5 ? c.c : [...c.c, ...Array(6 - c.c.length).fill(c.c[c.c.length - 1])],
				design: DESIGN.gear(),
				key: 'gear',
				emit: c.o.glow || 0,
			},
		},
	});
};
// clothes colours arrive as [main, trim, lining, sleeves, accent or pattern, metal]
const FIT = ['Main', 'Trim', 'Lining', 'Sleeves', 'Pattern', 'Metal'];
const PATS = Object.entries(PATTERNS);
const patPic = (k, c) => {
	const cv = document.createElement('canvas');
	cv.width = cv.height = 144;
	cv.className = 'pic';
	const g = cv.getContext('2d');
	const a = c.c[0];
	const b = c.c[4] || c.c[1];
	g.fillStyle = a;
	g.fillRect(0, 0, 144, 144);
	g.fillStyle = g.strokeStyle = b;
	const L = (n, w, f) => {
		g.lineWidth = w;
		for (let i = -n; i < n * 2; i++) {
			g.beginPath();
			f(i);
			g.stroke();
		}
	};
	if (k === 'stripes') for (let i = 0; i < 4; i++) g.fillRect(0, 10 + i * 36, 144, 18);
	if (k === 'pin')
		L(9, 3, i => {
			g.moveTo(i * 18, 0);
			g.lineTo(i * 18, 144);
		});
	if (k === 'checks')
		for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) (x + y) % 2 && g.fillRect(x * 24, y * 24, 24, 24);
	if (k === 'dots')
		for (let y = 0; y < 5; y++)
			for (let x = 0; x < 6; x++) {
				g.beginPath();
				g.arc(x * 32 + (y % 2) * 16, y * 32 + 8, 9, 0, 7);
				g.fill();
			}
	if (k === 'plaid') {
		g.globalAlpha = 0.45;
		for (let i = 0; i < 3; i++) {
			g.fillRect(i * 56, 0, 24, 144);
			g.fillRect(0, i * 56, 144, 24);
		}
		g.globalAlpha = 1;
		L(4, 3, i => {
			g.moveTo(i * 56 + 40, 0);
			g.lineTo(i * 56 + 40, 144);
			g.moveTo(0, i * 56 + 40);
			g.lineTo(144, i * 56 + 40);
		});
	}
	if (k === 'lattice')
		L(5, 5, i => {
			g.moveTo(i * 36, 0);
			g.lineTo(i * 36 + 144, 144);
			g.moveTo(i * 36, 0);
			g.lineTo(i * 36 - 144, 144);
		});
	if (k === 'argyle')
		for (let y = 0; y < 4; y++)
			for (let x = 0; x < 4; x++) {
				const X = x * 48;
				const Y = y * 48 + 24;
				g.beginPath();
				g.moveTo(X, Y - 24);
				g.lineTo(X + 20, Y);
				g.lineTo(X, Y + 24);
				g.lineTo(X - 20, Y);
				g.fill();
			}
	if (k === 'camo')
		for (const [x, y, w, h, r] of [
			[30, 30, 40, 18, 0.5],
			[104, 24, 30, 20, -0.6],
			[70, 78, 46, 20, 0.2],
			[20, 112, 34, 18, -0.4],
			[120, 118, 36, 20, 0.7],
		]) {
			g.beginPath();
			g.ellipse(x, y, w, h, r, 0, 7);
			g.fill();
		}
	if (k === 'flowers' || k === 'leaves' || k === 'hearts')
		for (const [x, y, r, a] of [
			[34, 36, 25, 0.2],
			[106, 44, 22, 1.1],
			[62, 104, 26, 2.2],
			[130, 116, 21, 0.7],
		]) {
			g.save();
			g.translate(x, y);
			g.beginPath();
			if (k === 'flowers') {
				g.rotate(a);
				for (let i = 0; i <= 60; i++) {
					const t = (i / 60) * 6.2832;
					const q = r * (0.62 + 0.42 * Math.abs(Math.cos(2.5 * t)));
					g[i ? 'lineTo' : 'moveTo'](Math.cos(t) * q, Math.sin(t) * q);
				}
				g.moveTo(r * 0.2, 0);
				g.arc(0, 0, r * 0.2, 0, 6.2832, true);
			} else if (k === 'leaves') {
				g.rotate(a);
				g.moveTo(0, -r * 1.2);
				g.quadraticCurveTo(r, 0, 0, r * 1.2);
				g.quadraticCurveTo(-r, 0, 0, -r * 1.2);
			} else {
				g.moveTo(0, r * 0.9);
				g.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.7, -r * 1.2, 0, -r * 0.45);
				g.bezierCurveTo(r * 0.7, -r * 1.2, r * 1.5, -r * 0.1, 0, r * 0.9);
			}
			g.fill();
			g.restore();
		}
	if (k === 'zigzag')
		L(6, 9, i => {
			for (let x = 0; x <= 6; x++) g[x ? 'lineTo' : 'moveTo'](x * 24, i * 34 + (x % 2) * 18);
		});
	if (k === 'stars')
		for (const [x, y, r] of [
			[34, 38, 20],
			[104, 54, 24],
			[52, 108, 22],
			[128, 122, 15],
		]) {
			g.beginPath();
			for (let i = 0; i < 10; i++) {
				const t = -Math.PI / 2 + (i * Math.PI) / 5;
				const q = i % 2 ? r * 0.44 : r;
				g[i ? 'lineTo' : 'moveTo'](x + Math.cos(t) * q, y + Math.sin(t) * q);
			}
			g.fill();
		}
	return cv;
};
const cloth = [
	Object.assign(pick('pat', 'Pattern', PATS, 'plain'), { pic: patPic }),
	rng('ps', 'Pattern size'),
	rng('fade', 'Fade to lining colour', 0, 0),
	pick('mat', 'Fabric', FABRICS, 'cotton'),
	rng('fold', 'Folds', 0.6, 0),
	tog('seams', 'Seams and stitching', 1),
	pick('detail', 'Detail', LEVELS, 'std'),
	pick(
		'stitchc',
		'Stitch colour',
		[
			['', 'Automatic'],
			['#ffffff', 'White'],
			['#ffb42e', 'Orange'],
			['#ff5a3c', 'Red'],
			['#23252f', 'Dark'],
		],
		'',
	),
	pick('stud', 'Studs', STUDS, 'snap'),
	pick('trimk', 'Edge trim', TRIMS, 'none'),
	rng('trimw', 'Trim width'),
	pick('wear', 'Wear', WEARS, 'clean'),
];
const fabric = (slot, c, J, more = {}, print) => {
	const o = {
		pat: c.o.pat,
		size: c.o.ps,
		fade: c.o.fade,
		split: c.o.split,
		...more,
		...(slot === 'legs' && SK.includes(c.s) ? { leg: 0, arms: 0 } : {}),
	}; /* a skirt goes round the body, not round a leg */
	const kind =
		slot !== 'legs'
			? 'plain'
			: SK.includes(c.s)
				? 'skirt'
				: /short|capri|pants|swim/.test(c.s)
					? 'short'
					: 'plain';
	const look = {
		dye: c.c,
		fn: WEARFN,
		design: DESIGN.wear(J, o),
		...(c.o.holes?.length ? { holes: c.o.holes } : {}),
		key: 'wear' + JSON.stringify(o) + (c.o.holes || []).map(q => q.f + (q.m || 0)).join(),
		detail: detailMap(slot, area(slot, J), J, kind, { ...c.o, style: c.s, busy: c.o.g && c.o.g !== 'none' }),
		...detailLook({ ...c.o, style: c.s, stitch: c.o.seams, mat: c.o.mat }),
	};
	return {
		[slot]: print === false ? look : inked(slot, c, J, look, print?.[0] || c.c[4], print?.[1] || c.c[1]),
	};
};
const hemmed = (key, J, o, made) => (+o.ruf ? [].concat(made, hemRuffle(J, key, { rows: o.ruf })) : made); // a ruffle at the hem, in the garment's second colour
// openings in a garment, see z/holes.js: the piece knows them too, so what lies below them stays
const opened = (made, slot, holes) => {
	if (holes?.length) for (const p of [].concat(made)) if (p?.pos && p.key === slot) p.holes = holes;
	return made;
};
const garment = (slot, make, more, print) => {
	BUILD[slot] = (c, J) => ({
		gear: [{ key: slot, make: j => opened(make(c, j), slot, c.o.holes) }],
		look: fabric(slot, c, J, typeof more === 'function' ? more(c) : more, print),
	});
};
const BARE = ['tank', 'pinafore', 'vest', 'puffvest', 'waistcoat', 'double', 'peplum'];
const arms = c => (BARE.includes(c.s) ? { arms: 0 } : {});
const PRINTPIC = o => {
	const g = o.find(q => q.k === 'g');
	g.pic = (k, c) => {
		const cv = document.createElement('canvas');
		cv.width = cv.height = 144;
		cv.className = 'pic';
		if (DRAW[k])
			cv.getContext('2d').drawImage(
				stampPic({ k, c: '#f6f7fb', b: '#8d94ad', t: c.o.w }, 128),
				14,
				14,
				116,
				116,
			);
		return cv;
	};
	return o;
};
const ONE = [
	['same', 'Same'],
	['none', 'None'],
	['short', 'Short'],
	['long', 'Long'],
];
const sleeveSides = o => ({
	...(o.sl && o.sl !== 'same' ? { left: o.sl } : {}),
	...(o.sr && o.sr !== 'same' ? { right: o.sr } : {}),
});
// A raised hood: ears sewn on, room inside, how far the point at the back hangs
const HOODED = (f, on) => [
	Object.assign(
		pick(
			'hears',
			'Hood ears',
			[
				['', 'None'],
				['cat', 'Cat'],
				['bear', 'Bear'],
				['bunny', 'Bunny'],
			],
			'',
		),
		{ for: f, on },
	),
	Object.assign(rng('hsize', 'Hood size'), { for: f, on }),
	Object.assign(rng('hpoint', 'Hood point'), { for: f, on }),
	Object.assign(tog('hfur', 'Fur edge'), { for: f, on }),
];
const hoodO = o => ({ ears: o.hears, room: o.hsize, point: o.hpoint, fur: o.hfur });
const TOPS = {
	tee: ['T-shirt'],
	shirt: ['Shirt'],
	blouse: ['Blouse'],
	polo: ['Polo'],
	tunic: ['Tunic'],
	hoodie: ['Hoodie'],
	ziphoodie: ['Zip hoodie'],
	longsleeve: ['Long sleeve'],
	sweater: ['Sweater'],
	turtle: ['Turtleneck'],
	tank: ['Vest top'],
	crop: ['Cropped tee'],
	croptee: ['Boxy tee'],
	dress: ['Dress'],
	longdress: ['Long-sleeve dress'],
	widedress: ['Straight dress'],
	pinafore: ['Pinafore'],
};
const SLEEVED = [
	'tee',
	'shirt',
	'blouse',
	'polo',
	'tunic',
	'hoodie',
	'ziphoodie',
	'longsleeve',
	'sweater',
	'turtle',
	'crop',
	'croptee',
];
Object.assign(
	slot(
		'top',
		'top',
		'Shirt',
		FIT,
		TOPS,
		[
			...PRINTPIC(printOpts),
			Object.assign(
				pick('neck', 'Neckline', [
					['crew', 'Round'],
					['wide', 'Wide'],
					['v', 'V-neck'],
					['scoop', 'Low round'],
				]),
				{ for: ['tee', 'longsleeve', 'sweater', 'tank', 'crop', 'croptee'] },
			),
			Object.assign(
				pick('hood', 'Hood', [
					['none', 'Down'],
					['up', 'Up'],
				]),
				{ for: ['hoodie', 'ziphoodie'] },
			),
			...HOODED(['hoodie', 'ziphoodie'], ['hood', ['up']]),
			Object.assign(rng('open', 'Open the zip', 0.4, 0), { for: ['ziphoodie'] }),
			Object.assign(
				pick('collar', 'Collar', [
					['point', 'Pointed'],
					['open', 'Open'],
					['round', 'Round'],
					['band', 'Band'],
					['none', 'None'],
				]),
				{ for: ['shirt', 'blouse'] },
			),
			Object.assign(pick('sl', 'Left sleeve', ONE, 'same'), { for: SLEEVED }),
			Object.assign(pick('sr', 'Right sleeve', ONE, 'same'), { for: SLEEVED }),
			Object.assign(rng('fit', 'Fit at the waist'), { for: [...SLEEVED, 'tank'] }),
			rng('len', 'Length'),
			Object.assign(rng('slv', 'Sleeve length'), { for: SLEEVED }),
			rng('size', 'Looseness'),
			Object.assign(tog('tuckin', 'Tucked in'), { for: [...SLEEVED, 'tank'] }),
			Object.assign(tog('split', 'Odd sleeves'), { for: SLEEVED }),
			Object.assign(pick('ruf', ...HEMS), { for: ['dress', 'widedress', 'longdress', 'pinafore'] }),
			...cloth,
		],
		{ s: 'hoodie', d: 1, c: ['#eceaf2', '#23252f', '#c9c6d6', '#23252f', '#ff5a3c', '#b9bdca'] },
	),
	{
		ink: 'top',
		tags: {
			polo: ['Casual', 'Sporty'],
			tunic: ['Fantasy'],
			tee: ['Casual', 'Street'],
			shirt: ['Smart'],
			blouse: ['Smart', 'Cute'],
			hoodie: ['Street', 'Cosy'],
			ziphoodie: ['Street', 'Cosy'],
			longsleeve: ['Casual'],
			sweater: ['Cosy', 'Smart'],
			turtle: ['Smart', 'Cosy'],
			tank: ['Sporty'],
			crop: ['Street', 'Sporty'],
			croptee: ['Street'],
			dress: ['Cute', 'Smart'],
			longdress: ['Cute', 'Fantasy'],
			pinafore: ['Cute'],
		},
	},
);
// tops that can end below the arms, see upperEdge in z/wear.js; on the others the setting rests
export const TOPPED = /^(tank|tee|longsleeve|crop|croptee|pinafore|dress|longdress|widedress)$/;
garment(
	'top',
	(c, J) => {
		const o = c.o.pull?.top && !TOPPED.test(c.s) ? { ...c.o, pull: { ...c.o.pull, top: undefined } } : c.o;
		const a = {
			...(o.pull ? { pull: o.pull } : {}),
			len: o.len,
			size: o.size,
			slv: o.slv,
			neck: o.neck,
			tuckin: o.tuckin,
			fit: o.fit,
			...sleeveSides(o),
		};
		switch (c.s) {
			case 'dress':
				return hemmed(
					'top',
					J,
					o,
					WEAR.dress(J, { ...(o.pull ? { pull: o.pull } : {}), sleeves: 'short', len: o.len, size: o.size }),
				);
			case 'widedress':
				return hemmed(
					'top',
					J,
					o,
					WEAR.dress(J, {
						...(o.pull ? { pull: o.pull } : {}),
						sleeves: 'wide',
						skirt: 'straight',
						len: o.len,
						size: o.size,
					}),
				);
			case 'longdress':
				return hemmed(
					'top',
					J,
					o,
					WEAR.dress(J, { ...(o.pull ? { pull: o.pull } : {}), sleeves: 'long', len: o.len, size: o.size }),
				);
			case 'pinafore':
				return hemmed(
					'top',
					J,
					o,
					WEAR.dress(J, { ...(o.pull ? { pull: o.pull } : {}), sleeves: 'none', len: o.len, size: o.size }),
				);
			case 'shirt':
			case 'blouse':
				return WEAR[c.s](J, { ...a, neck: undefined, collar: o.collar });
			case 'hoodie':
				return WEAR.hoodie(J, { ...a, hood: o.hood, ...hoodO(o) });
			case 'ziphoodie':
				return WEAR.hoodie(J, { ...a, hood: o.hood, ...hoodO(o), zip: 1, open: o.open });
			case 'turtle':
				return WEAR.sweater(J, { ...a, turtle: 1 });
			case 'crop':
				return WEAR.tee(J, { ...a, crop: 1 });
			case 'croptee':
				return WEAR.tee(J, {
					...a,
					crop: 1,
					size: Math.min(1, o.size + 0.7),
					slv: Math.min(1, o.slv + 0.35),
				});
			default:
				return WEAR[c.s](J, a);
		}
	},
	arms,
);
const COATS_ = {
	waistcoat: ['Suit waistcoat'],
	double: ['Double waistcoat'],
	peplum: ['Waistcoat with skirt'],
	cardigan: ['Cardigan'],
	kimono: ['Kimono'],
	yukata: ['Yukata'],
	lab: ['Lab coat'],
	officer: ['Officer coat'],
	bomber: ['Bomber'],
	varsity: ['Varsity'],
	track: ['Track jacket'],
	hooded: ['Hooded jacket'],
	denim: ['Denim jacket'],
	puffer: ['Puffer'],
	blazer: ['Blazer'],
	military: ['Uniform jacket'],
	vest: ['Waistcoat'],
	puffvest: ['Puffer vest'],
	robe: ['Robe'],
	coat: ['Long coat'],
	trench: ['Trench coat'],
};
const noSlv = ['vest', 'puffvest', 'waistcoat', 'double', 'peplum'];
const LAPEL = ['waistcoat', 'double', 'blazer', 'coat', 'lab', 'military', 'officer', 'denim', 'bomber'];
Object.assign(
	slot(
		'outer',
		'top',
		'Jacket',
		FIT,
		COATS_,
		[
			...printOpts,
			Object.assign(
				pick(
					'worn',
					'Worn',
					[
						['', 'On the shoulders'],
						['off', 'Off both shoulders'],
						['one', 'Off one side'],
						['draped', 'Over the shoulders'],
					],
					'',
				),
				{ for: Object.keys(COATS_).filter(k => !noSlv.includes(k)) },
			),
			rng('open', 'Open', 0.5, 0),
			Object.assign(
				pick('hood', 'Hood', [
					['none', 'Down'],
					['up', 'Up'],
				]),
				{ for: ['hooded'] },
			),
			...HOODED(['hooded'], ['hood', ['up']]),
			rng('fit', 'Fit at the waist'),
			Object.assign(
				pick(
					'lapel',
					'Collar',
					[
						['', 'As made'],
						['notch', 'Lapels'],
						['peak', 'Pointed lapels'],
						['shawl', 'Round lapels'],
						['stand', 'Stand-up'],
						['fold', 'Fold-down'],
						['none', 'None'],
					],
					'',
				),
				{ for: LAPEL },
			),
			Object.assign(
				pick(
					'rows',
					'Buttons',
					[
						['', 'As made'],
						['1', 'One row'],
						['2', 'Two rows'],
					],
					'',
				),
				{ for: LAPEL },
			),
			Object.assign(tog('chest', 'Chest pockets'), { for: LAPEL }),
			Object.assign(tog('ep', 'Shoulder straps'), { for: LAPEL }),
			rng('len', 'Length'),
			Object.assign(pick('sl', 'Left sleeve', ONE, 'same'), {
				for: Object.keys(COATS_).filter(k => !noSlv.includes(k)),
			}),
			Object.assign(pick('sr', 'Right sleeve', ONE, 'same'), {
				for: Object.keys(COATS_).filter(k => !noSlv.includes(k)),
			}),
			Object.assign(rng('slv', 'Sleeve length'), {
				for: Object.keys(COATS_).filter(k => !noSlv.includes(k)),
			}),
			rng('size', 'Looseness'),
			rng('flare', 'Flare', 0, 0),
			Object.assign(tog('split', 'Odd sleeves'), {
				for: Object.keys(COATS_).filter(k => !noSlv.includes(k)),
			}),
			...cloth,
		],
		{ d: 1, c: ['#ffd21f', '#23252f', '#2f3340', '#eceaf2', '#ff5a3c', '#c9ccd6'] },
	),
	{
		ink: 'outer',
		rare: 0.4,
		tags: {
			waistcoat: ['Smart'],
			double: ['Smart'],
			peplum: ['Smart', 'Fantasy'],
			cardigan: ['Cosy', 'Cute'],
			kimono: ['Fantasy', 'Smart'],
			yukata: ['Fantasy', 'Casual'],
			lab: ['Smart'],
			officer: ['Smart', 'Fantasy'],
			bomber: ['Street'],
			varsity: ['Street', 'Sporty'],
			track: ['Sporty'],
			hooded: ['Street'],
			denim: ['Casual', 'Street'],
			puffer: ['Street', 'Cosy'],
			blazer: ['Smart'],
			military: ['Smart', 'Fantasy'],
			vest: ['Smart'],
			puffvest: ['Street', 'Cosy'],
			robe: ['Fantasy', 'Cosy'],
			coat: ['Smart', 'Fantasy'],
			trench: ['Smart', 'Street'],
		},
	},
);
garment(
	'outer',
	(c, J) => {
		const o = c.o;
		const LP =
			{
				notch: { collar: 'lapel' },
				peak: { collar: 'lapel', lapel: 'peak' },
				shawl: { collar: 'lapel', lapel: 'shawl' },
				stand: { collar: 'stand' },
				fold: { collar: 'fold' },
				none: { collar: 'none' },
			}[LAPEL.includes(c.s) ? o.lapel : ''] || {};
		return (c.s === 'peplum' ? WEAR.waistcoat : WEAR.jacket)(J, {
			...(c.s === 'peplum' ? { style: 'peplum' } : {}),
			s: c.s === 'double' ? 'dbvest' : c.s,
			...(o.worn && o.worn !== 'draped' && !noSlv.includes(c.s) ? { wear: o.worn } : {}),
			...(o.pull ? { pull: o.pull } : {}),
			open: o.open,
			fit: o.fit,
			len: o.len,
			slv: o.slv,
			size: o.size,
			flare: o.flare,
			...LP,
			...(o.rows ? { rows: +o.rows } : {}),
			...(o.chest ? { chest: 1 } : {}),
			...(o.ep ? { epaulettes: 1 } : {}),
			...(c.s === 'hooded' ? { hood: o.hood, ...hoodO(o) } : {}),
			...sleeveSides(o),
		});
	},
	arms,
);
const LEG = {
	straight: ['Straight'],
	slim: ['Slim'],
	baggy: ['Baggy'],
	jogger: ['Joggers'],
	cargo: ['Cargos'],
	flare: ['Flared'],
	pyjama: ['Loose'],
	capri: ['Cropped'],
	shorts: ['Long shorts'],
	short: ['Shorts'],
	hotpants: ['Short shorts'],
	swim: ['Swim shorts'],
	harem: ['Harem trousers'],
	hakama: ['Hakama'],
	dungarees: ['Dungarees'],
	pleats: ['Pleated skirt'],
	ruffle: ['Ruffle skirt'],
	long: ['Long skirt'],
	slit: ['Side-slit skirt'],
	mermaid: ['Mermaid skirt'],
};
const SK = ['pleats', 'ruffle', 'long', 'slit', 'mermaid'];
Object.assign(
	slot(
		'legs',
		'legs',
		'Bottoms',
		['Main', 'Trim', 'Lining', 'Panels', 'Pattern', 'Metal'],
		LEG,
		[
			rng('len', 'Length'),
			Object.assign(rng('lenL', 'Left leg length'), {
				for: ['straight', 'slim', 'baggy', 'jogger', 'cargo', 'shorts', 'short', 'flare'],
			}),
			Object.assign(rng('lenR', 'Right leg length'), {
				for: ['straight', 'slim', 'baggy', 'jogger', 'cargo', 'shorts', 'short', 'flare'],
			}),
			Object.assign(
				pick(
					'hem',
					'Hem',
					[
						['', 'Plain'],
						['cuff', 'Turned up'],
						['fray', 'Frayed'],
						['fur', 'Fur'],
					],
					'',
				),
				{ for: ['hotpants'] },
			),
			Object.assign(
				pick('tie', 'Gathered at', [
					['ankle', 'Ankle'],
					['calf', 'Calf'],
					['knee', 'Knee'],
				]),
				{ for: ['harem'] },
			),
			Object.assign(rng('rise', 'Waist height'), { for: Object.keys(LEG).filter(k => !SK.includes(k)) }),
			Object.assign(tog('high', 'High waist'), { for: SK }),
			Object.assign(tog('buttons', 'Buttons'), { for: SK }),
			Object.assign(pick('ruf', ...HEMS), { for: SK }),
			Object.assign(rng('bag', 'Bagginess'), { for: Object.keys(LEG).filter(k => !SK.includes(k)) }),
			Object.assign(rng('size', 'Fullness'), { for: SK }),
			Object.assign(tog('pocket', 'Cargo pockets'), {
				for: ['straight', 'slim', 'baggy', 'jogger', 'shorts'],
			}),
			Object.assign(tog('knee', 'Knee panels'), { for: ['straight', 'slim', 'baggy', 'jogger', 'cargo'] }),
			Object.assign(tog('roll', 'Rolled up'), { for: ['straight', 'slim', 'baggy', 'cargo'] }),
			...cloth,
		],
		{ s: 'cargo', d: 1, c: ['#2b2e3a', '#23252f', '#23252f', '#3b3f4e', '#ff5a3c', '#b9bdca'] },
	),
	{
		ink: 'legs',
		tags: {
			straight: ['Casual', 'Smart'],
			slim: ['Casual', 'Street'],
			baggy: ['Street'],
			jogger: ['Sporty', 'Street'],
			cargo: ['Street'],
			flare: ['Casual'],
			pyjama: ['Cosy', 'Fantasy'],
			capri: ['Casual'],
			shorts: ['Street', 'Sporty'],
			short: ['Sporty', 'Casual'],
			hotpants: ['Street', 'Sporty'],
			swim: ['Sporty', 'Casual'],
			harem: ['Fantasy', 'Casual'],
			hakama: ['Fantasy'],
			dungarees: ['Casual', 'Cute'],
			slit: ['Smart', 'Fantasy'],
			mermaid: ['Fantasy'],
			pleats: ['Smart', 'Cute'],
			ruffle: ['Cute'],
			long: ['Smart', 'Fantasy'],
		},
	},
);
garment(
	'legs',
	(c, J) => {
		const o = c.o;
		return SK.includes(c.s)
			? hemmed(
					'legs',
					J,
					o,
					WEAR.skirt(J, {
						...(o.pull ? { pull: o.pull } : {}),
						s: c.s,
						len: o.len,
						size: o.size,
						high: o.high,
						buttons: o.buttons,
					}),
				)
			: c.s === 'dungarees'
				? WEAR.dungarees(J, { len: o.len, bag: o.bag })
				: WEAR.trousers(J, {
						...(c.s === 'hotpants' && o.hem ? { hem: o.hem } : {}),
						...(c.s === 'harem' ? { tie: o.tie } : {}),
						rise: o.rise,
						...(o.lenL ? { lenL: o.lenL } : {}),
						...(o.lenR ? { lenR: o.lenR } : {}),
						s: c.s === 'cargo' ? 'baggy' : c.s,
						len: o.len,
						bag: c.s === 'cargo' ? o.bag - 0.25 : o.bag,
						pocket: c.s === 'cargo' || o.pocket ? 1 : 0,
						knee: o.knee,
						roll: o.roll,
					});
	},
	{ leg: 1 },
);
{
	const S = Object.assign(
		slot(
			'shoes',
			'feet',
			'Shoes',
			['Upper', 'Sole', 'Lining', 'Collar', 'Laces', 'Metal'],
			{
				sneakers: ['Chunky sneakers'],
				hightop: ['High-tops'],
				trainer: ['Trainers'],
				loafer: ['Loafers'],
				boot: ['Work boots'],
				combat: ['Combat boots'],
				tall: ['Tall boots'],
				rain: ['Rain boots'],
				heelboot: ['Heeled ankle boots'],
				heeltall: ['Tall heeled boots'],
				pump: ['Heels'],
				slide: ['Slides'],
				sandal: ['Sandals'],
			},
			[
				rng('sole', 'Platform', 0),
				Object.assign(rng('len', 'Height'), {
					for: ['hightop', 'boot', 'combat', 'tall', 'rain', 'heelboot', 'heeltall'],
				}),
				Object.assign(rng('heel', 'Heel', 0, 0), { for: ['loafer', 'boot', 'combat', 'tall'] }),
			],
			{ s: 'sneakers', c: ['#ffffff', '#f2f0f6', '#23252f', '#3b3f4e', '#ff5a3c', '#15161d'] },
		),
		{
			names: { sneakers: ['Upper', 'Sole', 'Toe', 'Tongue', 'Stripe', 'Tread'] },
			sug: k =>
				({
					hightop: ['#d92b3a', '#ffffff', '#eceaf2', '#ffffff', '#ffffff', '#d4d8e4'],
					trainer: ['#eceef4', '#ffffff', '#3a8fff', '#23252f', '#3a8fff', '#d4d8e4'],
					loafer: ['#5a2f22', '#2a1a16', '#c98a5a', '#2a1a16', '#5a2f22', '#ffd98a'],
					boot: ['#c98a3a', '#4a3a30', '#5a3424', '#7a4a24', '#ffffff', '#d4d8e4'],
					combat: ['#2a2d36', '#1c1e26', '#3b3f4e', '#1c1e26', '#8f96aa', '#d4d8e4'],
					tall: ['#3a2a4e', '#1f1a2a', '#5a4a72', '#2a2238', '#5a4a72', '#d4d8e4'],
					rain: ['#ffd21f', '#ffffff', '#c98a1f', '#ffd21f', '#23252f', '#d4d8e4'],
					heelboot: ['#23252f', '#15161d', '#5b6070', '#23252f', '#5b6070', '#d4d8e4'],
					heeltall: ['#23252f', '#15161d', '#7a1020', '#23252f', '#5b6070', '#ffd98a'],
					pump: ['#a3203a', '#5a0c18', '#eceaf2', '#a3203a', '#a3203a', '#ffd98a'],
					slide: ['#2a2d36', '#3b3f4e', '#3b3f4e', '#1c1e26', '#eceef4', '#d4d8e4'],
					sandal: ['#7a4a2e', '#c98a5a', '#5a3424', '#5a3424', '#7a4a2e', '#ffd98a'],
				})[k] || ['#ffffff', '#f2f0f6', '#23252f', '#3b3f4e', '#ff5a3c', '#15161d'],
			tags: {
				sneakers: ['Street', 'Sporty'],
				hightop: ['Street'],
				trainer: ['Sporty', 'Casual'],
				loafer: ['Smart'],
				boot: ['Street', 'Casual'],
				combat: ['Street'],
				tall: ['Fantasy', 'Smart'],
				rain: ['Cute'],
				heelboot: ['Smart', 'Street'],
				heeltall: ['Fantasy', 'Smart'],
				pump: ['Smart'],
				slide: ['Casual'],
				sandal: ['Casual', 'Fantasy'],
			},
		},
	);
	BUILD.shoes = (c, J) =>
		c.s === 'sneakers'
			? {
					gear: [{ key: 'shoes', make: j => GEAR.sneakers(j, { sole: 0.3 + c.o.sole * 0.7 }) }],
					look: { shoes: { dye: c.c, design: DESIGN.gear(), key: 'gear', emit: 0 } },
				}
			: {
					gear: [
						{
							key: 'shoes',
							make: j =>
								WEAR.shoes(j, {
									s: c.s,
									sole: c.o.sole,
									len: c.o.len,
									...(c.o.heel ? { heel: c.o.heel } : {}),
								}),
						},
					],
					look: {
						shoes: { dye: c.c, fn: WEARFN, design: DESIGN.wear(J, { leg: 1 }), key: 'wear-shoes', emit: 0 },
					},
				};
}
// hair in layers
const TAILED = ['ponyhigh', 'ponylow', 'sidetail', 'twinhigh', 'twinlow', 'buntails', 'ribbontail', 'halfup'];
const LAYER = [
	rng('len', 'Length'),
	rng('vol', 'Volume'),
	rng('curl', 'Curl'),
	rng('spike', 'Spikiness'),
	rng('thick', 'Thickness'),
];
const SLANT = rng('slant', 'Longer on one side');
const STAND = rng('stand', 'Spikes that stand up', 0, 0);
const PARTING = [rng('part', 'Parting, for broad chunks'), rng('sweep', 'How far chunks lean')];
const EXTRA3 = [
	rng('size', 'Size'),
	rng('len', 'Length'),
	rng('curl', 'Curl'),
	rng('vol', 'Volume'),
	rng('up', 'Height'),
	rng('turn', 'Angle'),
	Object.assign(
		pick(
			'ends',
			'Ends',
			[
				['point', 'One point'],
				['layers', 'In layers'],
				['spikes', 'Spiky'],
				['fan', 'Fanned out'],
				['blunt', 'Cut straight'],
			],
			'point',
		),
		{ for: TAILED },
	),
	Object.assign(rng('split', 'How strong the ends are'), { for: TAILED }),
	pick(
		'side',
		'Which side',
		[
			['both', 'Both'],
			['left', 'Left'],
			['right', 'Right'],
		],
		'both',
	),
];
const hairSlot = (id, name, map, opts, pics) =>
	Object.assign(
		slot(
			id,
			'hair',
			name,
			['Own colour'],
			Object.fromEntries(
				Object.entries(map)
					.filter(([k]) => k !== 'none')
					.map(([k, q]) => [k, [q.n]]),
			),
			[...opts, tog('own', 'Use its own colour')],
			{ c: ['#ff5a3c'] },
		),
		{ zoom: 'head', shares: 'hair', layer: 1, pics },
	);
hairSlot('fringe', 'Front', HAIR.front, [...LAYER, SLANT, ...PARTING, STAND]);
hairSlot('sidelocks', 'Sides', HAIR.sides, [
	...LAYER,
	rng('sweep', 'Towards the face'),
	pick(
		'side',
		'Which side',
		[
			['both', 'Both'],
			['left', 'Left'],
			['right', 'Right'],
		],
		'both',
	),
]).pair = 1;
hairSlot('backhair', 'Back', HAIR.back, [...LAYER, SLANT, STAND]);
hairSlot('hx1', 'Extra 1', HAIR.extra, EXTRA3, 'hx');
hairSlot('hx2', 'Extra 2', HAIR.extra, EXTRA3, 'hx');
hairSlot('hx3', 'Extra 3', HAIR.extra, EXTRA3, 'hx');
// A raised hood holds the hair down, the way a hat does
const HOODPRESS = {
	y0: th => {
		const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th)));
		const t = Math.min(1, Math.max(0, (a - 0.75) / 0.45));
		return 0.085 - 0.2 * t * t * (3 - 2 * t);
	},
	r: { x: 0.132, y: 0.142, z: 0.142 },
	k: 0.955,
};
const hoodUp = C =>
	C.cape.s === 'hoodup' || ['top', 'outer'].some(k => /hood/.test(C[k].s) && C[k].o.hood === 'up');
export const layered = C => ['fringe', 'sidelocks', 'backhair'].some(k => C[k].s !== 'none');
const lay = c => ({ s: c.s, o: c.o });
// All layers go to the engine as one head of hair
export const hairOf = (C, J, B) => {
	const h = C.hair.c;
	const o = C.hair.o;
	const own = k => (C[k].s !== 'none' && C[k].o.own ? C[k].c[0] : h[0]);
	const ex = ['hx1', 'hx2', 'hx3'].filter(k => C[k].s !== 'none');
	const shape =
		C.wholehead.s !== 'none'
			? surfaceOf(J, C.wholehead.s, C.wholehead.o)
			: C.headform.s === 'critter'
				? critterSurface(B, C.headform.o)
				: undefined;
	const hin = {
		front: lay(C.fringe),
		sides: lay(C.sidelocks),
		...(C.sidelocks.R && C.sidelocks.R.s !== 'none'
			? {
					sides: { s: C.sidelocks.s, o: { ...C.sidelocks.o, side: 'left' } },
					sidesR: { s: C.sidelocks.R.s, o: { ...C.sidelocks.R.o, side: 'right' } },
				}
			: {}),
		back: lay(C.backhair),
		extra: ex.map(k => lay(C[k])),
		c: [h[0], h[1], h[2], h[3] || h[1], own('fringe'), ex.length ? own(ex[0]) : h[0]],
		tips: o.tips,
		build: o.build,
		inner: o.inner,
		two: o.two,
		c2: h[4] || h[1],
		at2: o.at2,
		streaks: +o.streaks || 1,
		streak: o.streak,
		at: o.at,
		locks: C.locks,
		strands: C.strands,
		hat: seatPress(HEADWEAR[C.hat.s]?.press, C.hat.o) || (hoodUp(C) ? HOODPRESS : undefined),
		glasses: !/^(none|eyepatch|goggles|monocle|blindfold|eyemask)$/.test(C.glasses.s),
	};
	const hsc = 1 + slider(C, 'head') * 0.22;
	return [hin, hsc, shape];
};
BUILD.backhair =
	BUILD.fringe =
	BUILD.sidelocks =
	BUILD.hx1 =
	BUILD.hx2 =
	BUILD.hx3 =
	BUILD.locks =
		(c, J, C, cfg, B) => {
			if (c === C.locks && !c.length && !C.strands) return;
			if (cfg.maned) return;
			cfg.maned = 1;
			return mane(...hairOf(C, J, B));
		};
// Moves and tilts what sits on the head
const SEATS = ['mx', 'my', 'mz', 'rx', 'ry', 'rz', 'scl', 'mir'];
const isSeated = o => SEATS.some(k => o?.[k]);
const DEGS = Math.PI / 180;
function seatPress(p, o) {
	if (!p || !isSeated(o) || typeof p.y0 !== 'function') return p;
	const up = (o.my || 0) * 0.02;
	const rz = Math.tan((o.rz || 0) * 16 * DEGS);
	const rx = Math.tan((o.rx || 0) * 16 * DEGS);
	const ry = (o.ry || 0) * 40 * DEGS;
	const k = 1 + (o.scl || 0) * 0.22;
	return {
		...p,
		y0: th => p.y0(th - ry) + up + Math.sin(th) * p.r.x * -rz + Math.cos(th) * p.r.z * -rx,
		r: { x: p.r.x * k, y: p.r.y * k, z: p.r.z * k },
		k: p.k - 0.016 * Math.min(2, Math.abs(o.rz || 0) + Math.abs(o.rx || 0)),
	};
}
function seated(L, J, B, o, id) {
	if (!isSeated(o)) return L;
	if (o.mir)
		L = L.map(p => {
			if (!p.pos || !p.idx) return p;
			const pos = p.pos.slice();
			const nor = p.nor?.slice();
			const idx = p.idx.slice();
			for (let i = 0; i < pos.length; i += 3) {
				pos[i] = -pos[i];
				if (nor) nor[i] = -nor[i];
			}
			for (let i = 0; i < idx.length; i += 3) {
				const t = idx[i + 1];
				idx[i + 1] = idx[i + 2];
				idx[i + 2] = t;
			}
			return { ...p, pos, ...(nor ? { nor } : {}), idx };
		});
	const E = new THREE.Euler((o.rx || 0) * 16 * DEGS, (o.ry || 0) * 40 * DEGS, (o.rz || 0) * -16 * DEGS);
	const M = new THREE.Matrix4()
		.makeRotationFromEuler(E)
		.scale(new THREE.Vector3(1, 1, 1).multiplyScalar(1 + (o.scl || 0) * 0.22));
	const N = new THREE.Matrix4().makeRotationFromEuler(E);
	const lo = [9, 9, 9];
	const hi = [-9, -9, -9];
	const v = new THREE.Vector3();
	for (const p of L)
		for (let i = 0; i < (p.pos?.length || 0); i++) {
			lo[i % 3] = Math.min(lo[i % 3], p.pos[i]);
			hi[i % 3] = Math.max(hi[i % 3], p.pos[i]);
		}
	const c = id === 'hat' ? headFrame(B).c : [0, 1, 2].map(i => (lo[i] + hi[i]) / 2);
	const d = [(o.mx || 0) * 0.02, (o.my || 0) * 0.02, (o.mz || 0) * 0.016];
	const put = a => {
		v.set(a[0] - c[0], a[1] - c[1], a[2] - c[2]).applyMatrix4(M);
		return [v.x + c[0] + d[0], v.y + c[1] + d[1], v.z + c[2] + d[2]];
	};
	return L.map(p => {
		if (!p.pos) return p;
		const pos = p.pos.slice();
		const nor = p.nor?.slice();
		for (let i = 0; i < pos.length; i += 3) {
			const a = put([pos[i], pos[i + 1], pos[i + 2]]);
			pos[i] = a[0];
			pos[i + 1] = a[1];
			pos[i + 2] = a[2];
			if (nor) {
				v.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix4(N);
				nor[i] = v.x;
				nor[i + 1] = v.y;
				nor[i + 2] = v.z;
			}
		}
		return {
			...p,
			pos,
			...(nor ? { nor } : {}),
			...(p.addBones ? { addBones: p.addBones.map(b => ({ ...b, at: b.at ? put(b.at) : b.at })) } : {}),
		};
	});
}

const six = (c, map) => map.map(i => (typeof i === 'string' ? i : c[Math.min(i, c.length - 1)]));
const drawn = (s, c, J, look) => (s.ink ? inked(s.ink, c, J, look) : look); // pieces people can draw on
const extra = (id, tab, name, cols, map, styles, opts, def, make, more = {}) => {
	const s = Object.assign(slot(id, tab, name, cols, styles, opts, def), more);
	BUILD[id] = (c, J, C) => {
		const o = {};
		return {
			gear: [
				{
					key: id,
					make: j =>
						[]
							.concat(make(c, j, C))
							.filter(Boolean)
							.map(q => ({ ...q, key: id })),
				},
			],
			look: {
				[id]: drawn(s, c, J, {
					dye: six(c.c, map),
					fn: WEARFN,
					design: DESIGN.wear(J, { arms: 0, ...o }),
					key: 'wear-extra',
					emit: 0,
				}),
			},
		};
	};
	return s;
};
const SIDES = pick(
	'side',
	'Which side',
	[
		['both', 'Both'],
		['left', 'Left'],
		['right', 'Right'],
	],
	'both',
);
extra(
	'neck',
	'top',
	'Neck',
	['Main', 'Second', 'Metal'],
	[0, 1, 0, 0, 1, 2],
	{
		tie: ['Tie'],
		loose: ['Loose tie'],
		bow: ['Bow tie'],
		ribbon: ['Ribbon'],
		cravat: ['Cravat'],
		scarf: ['Scarf'],
		cowl: ['Big cowl'],
		fur: ['Fur collar'],
		shawl: ['Fur shawl'],
		ruff: ['Fur ruff'],
		ruffle: ['Ruffled collar'],
		choker: ['Choker'],
		phones: ['Headphones'],
	},
	[
		Object.assign(rng('size', 'Size'), { for: ['scarf', 'cowl', 'fur', 'shawl', 'ruff', 'ruffle'] }),
		Object.assign(rng('high', 'Pull up'), { for: ['scarf', 'cowl'] }),
		Object.assign(
			pick(
				'ends',
				'Hanging ends',
				[
					[2, 'Two'],
					[1, 'One'],
					[0, 'None'],
				],
				2,
			),
			{ for: ['scarf'] },
		),
		Object.assign(rng('elen', 'Length of the ends'), { for: ['scarf'] }),
		Object.assign(tog('front', 'Ends at the front'), { for: ['scarf'] }),
		Object.assign(tog('fringe', 'Fringe'), { for: ['scarf'] }),
		Object.assign(tog('stripes', 'Stripes'), { for: ['scarf'] }),
		Object.assign(tog('open', 'Open at the front'), { for: ['fur', 'shawl', 'ruff', 'ruffle'] }),
		Object.assign(
			pick(
				'rows',
				'Rows',
				[
					[1, 'One'],
					[2, 'Two'],
				],
				1,
			),
			{ for: ['ruffle'] },
		),
		Object.assign(rng('folds', 'Folds'), { for: ['ruffle'] }),
	],
	{ c: ['#8f96aa', '#5b6070', '#d4d8e4'] },
	(c, J, C) => {
		const o = c.o;
		switch (c.s) {
			case 'tie':
			case 'loose':
			case 'bow':
			case 'ribbon':
			case 'cravat':
				return WEAR.tie(J, { s: c.s });
			case 'scarf':
				return WEAR.scarf(J, {
					high: o.high,
					size: Math.max(-1, o.size - 0.35),
					ends: +o.ends,
					elen: o.elen,
					front: o.front || rules(C).scarfFront,
					fringe: o.fringe,
					stripes: o.stripes,
				});
			case 'cowl':
				return WEAR.cowl(J, { high: o.high, size: o.size });
			case 'choker':
				return GEAR.choker(J);
			case 'phones':
				return GEAR.phones(J);
			default: {
				const r = [].concat(
					WEAR.fur(J, {
						s: c.s === 'fur' ? 'collar' : c.s,
						size: o.size,
						open: o.open,
						rows: o.rows,
						folds: o.folds,
					}),
				);
				return /^ruff/.test(c.s) ? r.map(p => ({ ...p, inCape: 1 })) : r;
			}
		}
	},
	{
		rare: 0.25,
		zoom: 'chest',
		sug: k =>
			({
				choker: ['#23252f', '#23252f', '#d4d8e4'],
				phones: ['#23252f', '#d9ff3a', '#d4d8e4'],
				fur: ['#c9ccd6', '#9aa0b0', '#d4d8e4'],
				shawl: ['#eceef4', '#c9ccd6', '#d4d8e4'],
				ruff: ['#eceef4', '#c9ccd6', '#d4d8e4'],
				ruffle: ['#ffffff', '#cfccde', '#d4d8e4'],
			})[k] || ['#d92b3a', '#7a1020', '#d4d8e4'],
		tags: {
			tie: ['Smart'],
			loose: ['Smart', 'Street'],
			bow: ['Smart', 'Cute'],
			ribbon: ['Cute'],
			cravat: ['Fantasy'],
			scarf: ['Cosy'],
			cowl: ['Cosy', 'Fantasy'],
			fur: ['Cosy'],
			shawl: ['Fantasy'],
			ruff: ['Fantasy'],
			ruffle: ['Cute', 'Fantasy'],
			choker: ['Street'],
			phones: ['Street'],
		},
	},
);
extra(
	'gloves',
	'top',
	'Hands',
	['Main', 'Trim'],
	[0, 1, 0, 0, 1, 1],
	{ gloves: ['Gloves'], fingerless: ['Fingerless'], long: ['Long gloves'], wraps: ['Arm wraps'] },
	[rng('len', 'Length'), SIDES],
	{ c: ['#23252f', '#ff5a3c'] },
	(c, J) => {
		const o = { len: c.o.len, side: c.o.side };
		return c.s === 'wraps'
			? WEAR.wraps(J, o)
			: WEAR.gloves(J, { ...o, fingerless: c.s === 'fingerless', long: c.s === 'long' });
	},
	{ rare: 0.25, zoom: 'chest', sug: k => (k === 'wraps' ? ['#eceaf2', '#c9c6d6'] : ['#23252f', '#ff5a3c']) },
);
extra(
	'belt',
	'legs',
	'Belt',
	['Strap', 'Second', 'Metal'],
	[0, 1, 0, 1, 1, 2],
	{
		belt: ['Belt'],
		big: ['Wide belt'],
		studs: ['Studded'],
		pouch: ['Hip pouch'],
		pouches: ['Two pouches'],
		strap: ['Hanging strap'],
	},
	[tog('over', 'Over the shirt', 1), tog('slouch', 'Slouched'), rng('y', 'Height')],
	{ c: ['#23252f', '#5b6070', '#d4d8e4'] },
	(c, J) =>
		GEAR.belt(J, {
			over: c.o.over,
			y: c.o.y,
			slouch: c.o.slouch,
			big: c.s === 'big',
			studs: c.s === 'studs',
			pouch: c.s === 'pouch' ? 1 : c.s === 'pouches' ? 2 : 0,
			strap: c.s === 'strap',
		}),
	{ rare: 0.35, zoom: 'legs' },
);
extra(
	'cape',
	'top',
	'Cape',
	['Main', 'Lining', 'Clasp', 'Edge'],
	[0, 3, 1, 0, 0, 2],
	{
		cloak: ['Cloak'],
		long: ['Long cape'],
		short: ['Short cape'],
		torn: ['Torn cloak'],
		half: ['Half cape'],
		capelet: ['Capelet'],
		hooded: ['Hooded capelet'],
		hoodup: ['Hood up'],
	},
	[
		Object.assign(
			pick('trim', 'Edge', [
				['band', 'Band'],
				['fur', 'Fur'],
				['ragged', 'Ragged'],
				['none', 'Plain'],
			]),
			{ for: ['cloak'] },
		),
		rng('len', 'Length'),
		rng('size', 'Fullness'),
		...HOODED(['hoodup']),
	],
	{ d: 1, c: ['#a3203a', '#3a1420', '#ffd98a', '#e8dcc4'] },
	(c, J) => {
		const o = { len: c.o.len, size: c.o.size };
		return c.s === 'cloak'
			? WEAR.cloak(J, { ...o, trim: c.o.trim })
			: /capelet|hood/.test(c.s)
				? WEAR.capelet(J, {
						...o,
						...(c.s === 'hoodup' ? hoodO(c.o) : {}),
						hood: c.s === 'hooded' ? 'down' : c.s === 'hoodup' ? 'up' : '',
					})
				: WEAR.cape(J, { ...o, s: c.s });
	},
	{
		ink: 'cape',
		rare: 0.1,
		zoom: 'full',
		rear: 1,
		tags: {
			cloak: ['Fantasy', 'Cosy'],
			long: ['Fantasy'],
			short: ['Fantasy'],
			torn: ['Fantasy'],
			half: ['Fantasy', 'Smart'],
			capelet: ['Cute', 'Fantasy'],
			hooded: ['Cute', 'Fantasy'],
			hoodup: ['Fantasy'],
		},
	},
);
const PLATE = ['Plate', 'Edges', 'Straps', 'Glow', 'Metal'];
const PM = [0, 1, 2, 0, 3, 4];
extra(
	'armour',
	'top',
	'Armour',
	PLATE,
	PM,
	{ plate: ['Chest plate'], leather: ['Leather rig'], harness: ['Harness'] },
	[],
	{ c: ['#a9b0c4', '#5b6480', '#3a3f50', '#3ce0ff', '#d4d8e4'] },
	(c, J) => WEAR.plate(J, { s: c.s }),
	{
		rare: 0.1,
		zoom: 'chest',
		sug: k =>
			({
				leather: ['#5a3a28', '#a3203a', '#3a2a20', '#ffd98a', '#ffd98a'],
				harness: ['#4a3024', '#4a3024', '#3a2a20', '#ffd98a', '#ffd98a'],
			})[k] || ['#a9b0c4', '#5b6480', '#3a3f50', '#3ce0ff', '#d4d8e4'],
	},
);
extra(
	'shoulders',
	'top',
	'Shoulders',
	PLATE.slice(0, 2),
	[0, 1, 1, 0, 1, 1],
	{ two: ['Two plates'], three: ['Three plates'], one: ['Single guard'] },
	[SIDES],
	{ c: ['#5b6480', '#a9b0c4'] },
	(c, J) => WEAR.pauldrons(J, { n: { one: 1, two: 2, three: 3 }[c.s], side: c.o.side }),
	{ rare: 0.08, zoom: 'chest' },
);
extra(
	'bracers',
	'top',
	'Guards',
	PLATE.slice(0, 2),
	[0, 1, 1, 0, 1, 1],
	{ arms: ['Arm guards'], shins: ['Shin guards'], both: ['Arms and shins'] },
	[SIDES],
	{ c: ['#4a3024', '#5b6480'] },
	(c, J) => {
		const o = { side: c.o.side };
		const A = () => [].concat(WEAR.bracers(J, o));
		const L = () => [].concat(WEAR.bracers(J, { ...o, at: 'shin' }));
		return c.s === 'arms' ? A() : c.s === 'shins' ? L() : [...A(), ...L()];
	},
	{ rare: 0.08, zoom: 'full' },
);
extra(
	'back',
	'top',
	'Bags and bows',
	['Main', 'Trim', 'Metal'],
	[0, 1, 0, 1, 1, 2],
	{
		backpack: ['Backpack'],
		mini: ['Mini backpack'],
		hiking: ['Big rucksack'],
		satchel: ['Satchel'],
		bow: ['Big bow'],
		nape: ['Bow at the neck'],
	},
	[
		rng('size', 'Size'),
		Object.assign(
			pick(
				'side',
				'Which side',
				[
					['left', 'Left'],
					['right', 'Right'],
				],
				'left',
			),
			{ for: ['satchel'] },
		),
	],
	{ c: ['#ff5a3c', '#23252f', '#d4d8e4'] },
	(c, J) =>
		/pack|mini|hiking/.test(c.s)
			? WEAR.backpack(J, { s: c.s, size: c.o.size })
			: c.s === 'satchel'
				? WEAR.satchel(J, { size: c.o.size, side: c.o.side })
				: WEAR.bow(J, { size: c.o.size, at: c.s === 'nape' ? 'nape' : 'waist' }),
	{ rare: 0.12, zoom: 'full', rear: 1 },
);
extra(
	'sleeves',
	'top',
	'Loose sleeves',
	['Main', 'Band'],
	[0, 1, 0, 0, 1, 1],
	{ plain: ['Plain'], bell: ['Bell'], puff: ['Puffed'], kimono: ['Kimono'] },
	[SIDES, rng('top', 'How high'), rng('size', 'Fullness')],
	{ c: ['#eceaf2', '#23252f'] },
	(c, J) => WEAR.sleeves(J, { s: c.s, side: c.o.side, top: c.o.top, size: c.o.size }),
	{ rare: 0.06, zoom: 'chest' },
);
{
	const M4 = ['Shell', 'Edges', 'Joints', 'Light', 'Metal'];
	const dye = c => [c[0], c[1], c[1], c[2], c[3], c[4]];
	const S = { plate: ['Plated'], slim: ['Slim'], heavy: ['Heavy'] };
	const D = { c: ['#c9ccd6', '#5b6480', '#23252f', '#3ce0ff', '#d4d8e4'] };
	for (const [id, n, tab, k] of [
		['mecharm', 'Machine arm', 'animal', 'arm'],
		['mechleg', 'Machine leg', 'animal', 'leg'],
	]) {
		Object.assign(slot(id, tab, n, M4, S, [SIDES], D), {
			odd: 1,
			rare: 0.05,
			zoom: k === 'arm' ? 'chest' : 'legs',
		});
		BUILD[id] = (c, J) => ({
			gear: [
				{
					key: id,
					make: j =>
						[]
							.concat(MECH[k](j, { s: c.s, side: c.o.side }))
							.filter(Boolean)
							.map(q => (q.later ? q : { ...q, key: id })),
				},
			],
			look: {
				[id]: {
					dye: dye(c.c),
					fn: WEARFN,
					design: DESIGN.wear(J, { leg: 1, knit: false }),
					key: 'wear-mech',
					emit: 0.5,
				},
			},
		});
	}
}
const SOCK = { ankle: 0.1, crew: 0.24, knee: 0.43, over: 0.6 };
extra(
	'socks',
	'feet',
	'Socks',
	['Main', 'Stripes', 'Pattern'],
	[0, 1, 0, 0, 1, 1],
	{
		ankle: ['Ankle socks'],
		crew: ['Crew socks'],
		knee: ['Knee socks'],
		over: ['Over the knee'],
		tights: ['Tights'],
		warmers: ['Leg warmers'],
		wraps: ['Shin wraps'],
	},
	[
		Object.assign(pick('pat', 'Pattern', Object.entries(LEGPATS), 'none'), {
			pic: legPic,
			for: [...Object.keys(SOCK), 'tights'],
		}),
		Object.assign(pick('patw', 'Where', Object.entries(LEGWHERE), 'all'), {
			for: [...Object.keys(SOCK), 'tights'],
		}),
		Object.assign(rng('ps', 'Pattern size'), { for: [...Object.keys(SOCK), 'tights'] }),
		Object.assign(tog('sheer', 'Sheer'), { for: [...Object.keys(SOCK), 'tights'] }),
		Object.assign(rng('see', 'How much shows through', 0.5, 0), {
			for: [...Object.keys(SOCK), 'tights'],
			on: ['sheer', [1]],
		}),
		rng('len', 'Length'),
		Object.assign(tog('stripe', 'Stripes', 1), { for: Object.keys(SOCK) }),
		Object.assign(rng('size', 'Slouch'), { for: ['warmers'] }),
	],
	{ c: ['#ffffff', '#23252f', '#ff5a7a'] },
	() => null,
	{ rare: 0.6, zoom: 'feet' },
);
{
	const worn = BUILD.socks;
	BUILD.socks = (c, J, C) => {
		const leg = SOCK[c.s] || c.s === 'tights';
		const pat = c.o.pat && c.o.pat !== 'none';
		const on = leg && (pat || c.o.sheer);
		const P = on
			? {
					pat: c.o.pat || 'none',
					size: c.o.ps || 0,
					where: c.o.patw || 'all',
					c: c.c[2] || c.c[1],
					...(c.o.sheer ? { see: 0.25 + 0.65 * (c.o.see ?? 0.5) } : {}),
				}
			: null;
		if (SOCK[c.s])
			return {
				look: {
					body: {
						sockY: Math.max(0.05, Math.min(0.66, SOCK[c.s] * (1 + c.o.len * 0.35))),
						sock: [c.c[0], c.c[1], pat && P ? 0 : c.o.stripe],
						...(P ? { sockP: P } : {}),
					},
				},
			};
		const r = {
			...worn(c, J, C),
			gear: [
				{
					key: 'socks',
					make: j =>
						[]
							.concat(
								c.s === 'tights'
									? WEAR.tights(j)
									: c.s === 'wraps'
										? WEAR.wraps(j, { at: 'shin', len: c.o.len })
										: WEAR.warmers(j, { len: c.o.len, size: c.o.size }),
							)
							.filter(Boolean)
							.map(q => ({ ...q, key: 'socks' })),
				},
			],
		};
		if (P && r.look?.socks) {
			const L = r.look.socks;
			const h = J[H('L_UpperLeg')][1];
			r.look = {
				...r.look,
				socks: {
					...L,
					stitchC: C?.skin?.c?.[0] || '#ffe6da',
					dye: [...L.dye.slice(0, 5), P.c],
					design:
						L.design +
						' if (int(vG + .5) == 0 && gl_FrontFacing) ' +
						legCode(J, P, {
							top: (J[H('L_LowerLeg')][1] * 0.66 + h * 0.34).toFixed(4),
							col: 'uC[5]',
							skin: 'uStitch',
						}),
				},
			};
		}
		return r;
	};
}
// ears, horns, tails, wings
for (const g of ['ears', 'tails', 'extras']) {
	Object.assign(CREATURE[g], CREATURE2[g]);
	COATS[g] = { ...COATS[g], ...COATS2[g] };
}
const PINK = '#ffb3c4';
const names = (g, L) =>
	Object.fromEntries(
		Object.keys(g)
			.filter(k => L[k])
			.map(k => [k, [L[k]]]),
	);

const BESIDE = { tophat: ['hyena', 'fox'], chef: ['fox'] };
/* ears that sit beside this hat while it is on */ const UNDER = {
	tophat: {
		ears: { cat: 0.6, wolf: 0.25, lynx: 0.25, raccoon: 0.25, bear: 0.25 },
		horns: { small: 0.6, halo: 0.1 },
	},
	chef: {
		ears: {
			cat: 0.6,
			wolf: 0.25,
			lynx: 0.25,
			hyena: 0.2,
			raccoon: 0.25,
			bear: 0.25,
			horse: 0.25,
			folded: 0.25,
		},
		horns: { small: 0.6, halo: 0.1, swept: 0.25 },
	},
};
const swallowed = (id, c, C) => {
	const most = (id === 'ears' || id === 'horns') && UNDER[C.hat.s]?.[id]?.[c.s];
	return most !== undefined && most !== false && Math.max(c.o.size || 0, c.o.len || 0) <= most;
};
const creature = (id, group, tab, name, cols, L, opts, def, more) => {
	const s = slot(id, tab, name, cols, names(CREATURE[group], L), opts, def);
	Object.assign(s, { odd: 1 }, more);
	const pad = c => [...c, ...Array(6 - c.length).fill(c[0])];
	BUILD[id] = (c, J0, C) => {
		if (swallowed(id, c, C)) return;
		const o0 = s.ask ? s.ask(c.o, C) : c.o;
		const o =
			id === 'ears' && C && BESIDE[C.hat.s]?.includes(c.s)
				? { ...o0, pos: 0.8 + 0.2 * Math.max(0, o0.pos || 0) }
				: o0;
		return {
			gear: [{ key: id, make: J => [].concat(CREATURE[group][c.s](J, o)).map(q => ({ ...q, key: id })) }],
			look: {
				[id]: drawn(s, c, J0, {
					dye: pad(c.c),
					dyeing: false,
					design: COAT[COATS[group][c.s]](),
					key: 'c' + COATS[group][c.s],
					emit: 0.6,
				}),
			},
		};
	};
	return s;
};
creature(
	'ears',
	'ears',
	'animal',
	'Ears',
	['Fur', 'Inside', 'Fluff', 'Tips', 'Piercing'],
	{
		cat: 'Cat',
		wolf: 'Wolf',
		fox: 'Fox',
		raccoon: 'Raccoon',
		bear: 'Bear',
		bunny: 'Bunny',
		floppy: 'Floppy dog',
		...NAMES2.ears,
		elf: 'Elf',
		fin: 'Fins',
		feather: 'Head wings',
	},
	[
		rng('size', 'Size'),
		rng('len', 'Length'),
		rng('fat', 'Width'),
		rng('droop', 'Droop'),
		pick(
			'ring',
			'Piercing',
			[
				[0, 'None'],
				[1, 'Left'],
				[-1, 'Right'],
				[2, 'Both'],
				[3, 'Two each'],
			],
			0,
		),
		rng('pos', 'Top to side'),
		rng('tilt', 'Tilt'),
		rng('turn', 'Turn'),
		rng('fluff', 'Inner fluff'),
		rng('torn', 'Torn edge'),
	],
	{ c: ['#5a3a2a', PINK, '#fff2ea', '#5a3a2a', '#e2b64a'] },
	{
		rare: 0.75,
		sug: (k, C) => {
			const h = C.hair.c[0];
			const sk = C.skin.c[0];
			return (
				{
					fox: ['#f08a35', '#fff0e2', '#ffffff', '#2f2430'],
					raccoon: ['#3a3a48', '#6a5f74', '#cfcad8', '#3a3a48'],
					elf: [sk, mix(sk, '#ff6a5a', 0.35), sk, sk],
					fin: ['#2f8f9a', '#6ff0d8', '#6ff0d8', '#2f8f9a'],
					feather: ['#ffffff', '#f6e4ea', '#ffffff', '#ffffff'],
				}[k] ||
				(/robot|hyena|ragged/.test(k) ? COLOURS2.ears[k] : null) || [h, PINK, mix(h, '#ffffff', 0.75), h]
			);
		},
	},
);
{
	const S = of('ears');
	const all = Object.keys(S.styles).filter(k => k !== 'none' && k !== 'own');
	const was = S.sug;
	S.styles.own = ['Own'];
	for (const k of ['droop', 'pos', 'tilt', 'turn']) {
		const o = S.opts.find(o => o.k === k);
		if (o) o.for ||= all;
	}
	for (const o of [
		rng('at', 'From top to side'),
		rng('up', 'How high they start'),
		rng('back', 'To the front or back'),
		rng('base', 'Wide at the root'),
		rng('mid', 'Wide in the middle'),
		rng('end', 'Wide at the tip'),
		rng('u1', 'Root up or down'),
		rng('s1', 'Root to the front or back'),
		rng('u2', 'Middle up or down'),
		rng('s2', 'Middle to the front or back'),
		rng('u3', 'Tip up or down'),
		rng('s3', 'Tip to the front or back'),
		rng('cup', 'How hollow', 0.5, 0),
		rng('face', 'Which way they open'),
		rng('rim', 'Outer edge', 0.4, 0),
		pick(
			'tipk',
			'Tip',
			[
				['point', 'Pointed'],
				['round', 'Round'],
				['notch', 'Notched'],
			],
			'point',
		),
	]) {
		o.for = ['own'];
		S.opts.push(o);
		S.def.o[o.k] = o.d;
	}
	S.sug = (k, C) => (k === 'own' ? ['#96aa6e', '#e8dca8', '#f4efd8', '#6e8250', '#e2b64a'] : was?.(k, C));
}
const HORNS = {
	small: 'Small',
	curved: 'Curved',
	ram: 'Ram',
	swept: 'Swept back',
	long: 'Long',
	unicorn: 'Unicorn',
	antlers: 'Antlers',
	crescent: 'Crescent',
	...NAMESH,
};
Object.assign(CREATURE.horns, CREATURE.extras);
COATS.horns = { ...COATS.horns, ...COATS.extras };
creature(
	'horns',
	'horns',
	'animal',
	'Horns',
	['Base', 'Tips'],
	{ ...HORNS, halo: 'Halo', antennae: 'Antennae' },
	[
		rng('size', 'Size'),
		rng('len', 'Length'),
		rng('fat', 'Thickness'),
		rng('curl', 'Curl'),
		pick(
			'one',
			'Which side',
			[
				[0, 'Both'],
				[1, 'Left'],
				[-1, 'Right'],
			],
			0,
		),
		pick(
			'snap',
			'Broken',
			[
				[0, 'No'],
				[1, 'Left'],
				[-1, 'Right'],
				[2, 'Both'],
			],
			0,
		),
		rng('pos', 'Front to side'),
		rng('spread', 'Spread'),
		rng('tilt', 'Tilt'),
	],
	{ c: ['#e9e2d2', '#ffffff'] },
	{
		rare: 0.3,
		sug: k =>
			({
				small: ['#3a2a38', '#ff5a7a'],
				curved: ['#ffd3e2', '#fff4f8'],
				ram: ['#c9b79a', '#f2e8d4'],
				swept: ['#2a2233', '#d92b4a'],
				antlers: ['#7a5236', '#e8d4b0'],
				halo: ['#ffe27a', '#ffe27a'],
				antennae: ['#2f2c3a', '#d9ff3a'],
				unicorn: ['#fff0c8', '#ffffff'],
				...COLOURSH,
			})[k] || ['#e9e2d2', '#ffffff'],
	},
);
{
	const S = of('horns');
	const all = Object.keys(S.styles).filter(k => k !== 'none' && k !== 'own');
	const was = S.sug;
	S.styles.own = ['Own'];
	for (const k of ['curl', 'snap', 'pos', 'spread', 'tilt']) {
		const o = S.opts.find(o => o.k === k);
		if (o) o.for ||= all;
	}
	for (const o of [
		rng('at', 'Front to side'),
		rng('up', 'How high they start'),
		rng('base', 'Thick at the root'),
		rng('mid', 'Thick in the middle'),
		rng('end', 'Thick at the tip'),
		rng('u1', 'Root up or down'),
		rng('s1', 'Root to the side'),
		rng('u2', 'Middle up or down'),
		rng('s2', 'Middle to the side'),
		rng('u3', 'Tip up or down'),
		rng('s3', 'Tip to the side'),
		rng('flat', 'Round to blade', 0, 0),
		Object.assign(rng('turn', 'Turn the blade'), {}),
		pick(
			'tipk',
			'Tip',
			[
				['point', 'Pointed'],
				['round', 'Round'],
				['fork', 'Forked'],
			],
			'point',
		),
		rng('ridge', 'Ridges', 0, 0),
		pick(
			'rings',
			'How many ridges',
			[
				[4, 'Few'],
				[8, 'Some'],
				[14, 'Many'],
			],
			8,
		),
	]) {
		o.for = ['own'];
		S.opts.push(o);
		S.def.o[o.k] = o.d;
	}
	S.sug = (k, C) => (k === 'own' ? ['#78a06e', '#d8e2a8'] : was?.(k, C));
}
creature(
	'tail',
	'tails',
	'animal',
	'Tail',
	['Main', 'Tip or belly', 'Spines'],
	{
		cat: 'Cat',
		lion: 'Lion',
		wolf: 'Wolf',
		fox: 'Fox',
		raccoon: 'Ringed',
		dragon: 'Dragon',
		devil: 'Devil',
		puff: 'Bunny puff',
		shark: 'Shark',
		...NAMES2.tails,
	},
	[
		rng('size', 'Size'),
		rng('len', 'Length'),
		rng('fat', 'Fluffiness'),
		rng('curl', 'Curl'),
		rng('droop', 'Droop'),
		rng('tip', 'Tip length'),
	],
	{ d: 1, c: ['#5a3a2a', '#fff2ea', '#ffd21f'] },
	{
		ink: 'tail',
		rear: 1,
		rare: 0.75,
		sug: (k, C) => {
			const h = C.ears.s !== 'none' ? C.ears.c[0] : C.hair.c[0];
			return (
				{
					fox: ['#f08a35', '#ffffff', '#ffffff'],
					raccoon: ['#3a3a48', '#a9a4b8', '#3a3a48'],
					dragon: ['#22857e', '#a9dfe0', '#ffc62f'],
					devil: ['#a3203a', '#2a1a28', '#a3203a'],
					shark: ['#5480b0', '#eef2fa', '#5480b0'],
					puff: [mix(h, '#ffffff', 0.6), '#ffffff', '#ffffff'],
				}[k] ||
				COLOURS2.tails[k] || [h, mix(h, '#ffffff', 0.7), h]
			);
		},
	},
);
{
	const S = of('tail');
	const all = Object.keys(S.styles).filter(k => k !== 'none' && k !== 'own');
	const was = S.sug;
	S.styles.own = ['Own'];
	for (const k of ['fat', 'tip']) {
		const o = S.opts.find(o => o.k === k);
		if (o) o.for ||= all;
	}
	for (const o of [
		rng('root', 'Thick at the root'),
		rng('mid', 'Thick in the middle'),
		rng('end', 'Thick at the tip'),
		rng('flat', 'Broad to high'),
		rng('u1', 'Root up or down'),
		rng('s1', 'Root to the side'),
		rng('u2', 'Middle up or down'),
		rng('s2', 'Middle to the side'),
		rng('u3', 'Tip up or down'),
		rng('s3', 'Tip to the side'),
		pick(
			'tipk',
			'Tip',
			[
				['round', 'Round'],
				['point', 'Pointed'],
				['lobesup', 'Two lobes upright'],
				['lobesflat', 'Two lobes flat'],
				['tuft', 'Tuft'],
				['club', 'Club'],
			],
			'round',
		),
		Object.assign(rng('tips', 'Size of the tip'), { on: ['tipk', ['lobesup', 'lobesflat', 'tuft', 'club']] }),
		Object.assign(rng('tipu', 'One lobe longer'), { on: ['tipk', ['lobesup']] }),
		pick(
			'big',
			'One large fin',
			[
				['none', 'None'],
				['top', 'On top'],
				['sides', 'Both sides'],
				['below', 'Below'],
			],
			'none',
		),
		Object.assign(rng('bigat', 'Along the tail', 0.4, 0), { on: ['big', ['top', 'sides', 'below']] }),
		Object.assign(rng('bigh', 'Large fin height', 0.4, 0), { on: ['big', ['top', 'sides', 'below']] }),
		Object.assign(rng('bigw', 'Large fin width', 0.4, 0), { on: ['big', ['top', 'sides', 'below']] }),
		rng('under', 'Underside', 0.4, 0),
		pick(
			'fins',
			'Rows of fins',
			[
				[0, 'None'],
				[3, '3'],
				[5, '5'],
				[7, '7'],
				[10, '10'],
			],
			0,
		),
		Object.assign(
			pick(
				'finat',
				'Where',
				[
					['top', 'On top'],
					['sides', 'Both sides'],
					['all', 'All three'],
					['below', 'Below'],
				],
				'top',
			),
			{ on: ['fins', [3, 5, 7, 10]] },
		),
		Object.assign(rng('finh', 'Fin height', 0.4, 0), { on: ['fins', [3, 5, 7, 10]] }),
		Object.assign(rng('finw', 'Fin width', 0.4, 0), { on: ['fins', [3, 5, 7, 10]] }),
		Object.assign(rng('lean', 'Lying back', 0.5, 0), { on: ['fins', [3, 5, 7, 10]] }),
		pick(
			'way',
			'How it moves',
			[
				['drag', 'Heavy'],
				['float', 'Floating'],
				['curl', 'Curling'],
				['swish', 'Swishing'],
			],
			'drag',
		),
	]) {
		o.for = ['own'];
		S.opts.push(o);
		S.def.o[o.k] = o.d;
	}
	S.sug = (k, C) => (k === 'own' ? ['#7a4e80', '#f2b07a', '#e0906a'] : was?.(k, C));
}
creature(
	'wings',
	'wings',
	'animal',
	'Wings',
	['Feathers', 'Middle', 'Detail'],
	{ feather: 'Feathered', bat: 'Bat', fairy: 'Fairy' },
	[
		tog('back', 'On back', 1),
		tog('hips', 'On hips'),
		tog('calves', 'On calves'),
		rng('size', 'Size'),
		rng('len', 'Length'),
		rng('fat', 'Fullness'),
		rng('droop', 'Folded'),
	],
	{ c: ['#ffffff', '#f1e2e8', '#ffffff'] },
	{
		rear: 1,
		rare: 0.35,
		ask: (o, C) => ({
			...o,
			caped: !!C && C.cape.s !== 'none',
			at: ['back', 'hips', 'calves'].filter(k => o[k]),
		}),
		sug: k =>
			({ bat: ['#2a2233', '#a3283c', '#e8d8c0'], fairy: ['#ffffff', '#9fe8ff', '#e8fbff'] })[k] || [
				'#ffffff',
				'#f1e2e8',
				'#ffffff',
			],
	},
);
creature(
	'extras',
	'extras',
	'animal',
	'Extras',
	['Main', 'Second'],
	NAMES2.extras,
	[
		rng('size', 'Size'),
		rng('len', 'Length'),
		rng('fat', 'Thickness'),
		rng('curl', 'Curl'),
		Object.assign(rng('count', 'How many'), { for: ['tentacles'] }),
	],
	{ c: ['#7a5ac8', '#f2b8e0'] },
	{ rare: 0.08, sug: k => COLOURS2.extras[k] },
);
// animal heads, fur, paws

const fromEngine = map => {
	const by = {};
	for (const [k, q] of Object.entries(map))
		for (const [o, v] of Object.entries(q.opts || {})) {
			const id = o + '|' + JSON.stringify(v);
			(by[id] ||= { o, v, for: [] }).for.push(k);
		}
	const seen = {};
	const out = [];
	const keys = {};
	for (const { o, v, for: f } of Object.values(by)) {
		const n = (seen[o] = (seen[o] || 0) + 1);
		const k = n > 1 ? o + n : o;
		for (const s of f) (keys[s] ||= {})[k] = o;
		out.push(
			Object.assign(
				v[1] === 'toggle'
					? tog(k, v[0], v[2])
					: Array.isArray(v[1])
						? pick(
								k,
								v[0],
								v[1].map(q => (Array.isArray(q) ? q : [q, q])),
								v[2],
							)
						: rng(k, v[0], v[3], v[1]),
				{ for: f },
			),
		);
	}
	return {
		opts: out,
		read: c => Object.fromEntries(Object.entries(keys[c.s] || {}).map(([k, o]) => [o, c.o[k]])),
	};
};
const label = m =>
	Object.fromEntries(
		Object.entries(m)
			.filter(([k, q]) => k !== 'human' && !q.hidden)
			.map(([k, q]) => [k, [q.n]]),
	);
COATS_FUR.panels = PANELS;
{
	const E = fromEngine(COATS_FUR);
	const S = slot('coat', 'animal', 'Fur', ['Fur', 'Pale', 'Marks', 'Socks'], label(COATS_FUR), E.opts, {
		c: ['#e8973a', '#fff2e0', '#4a2c20', '#fff2e0'],
	});
	Object.assign(S, {
		odd: 1,
		rare: 0.2,
		zoom: 'full',
		sug: k =>
			({
				wolf: ['#c4c7d2', '#ffffff', '#5b6070', '#ffffff'],
				caracal: ['#c98f5a', '#fff2e0', '#2a2226', '#c98f5a'],
				redpanda: ['#d9602e', '#fff2e0', '#5a2418', '#2f1a16'],
				siamese: ['#efe3d2', '#fff8ec', '#4a3630', '#4a3630'],
				tiger: ['#f29a3a', '#fff4e6', '#2a2024', '#fff4e6'],
				leopard: ['#eceef4', '#ffffff', '#3a3f52', '#eceef4'],
				spots: ['#e8c48a', '#fff4e6', '#4a3024', '#e8c48a'],
				badger: ['#7d8290', '#ffffff', '#23252f', '#23252f'],
				cow: ['#ffffff', '#ffe6da', '#3a2a26', '#3a2a26'],
				panda: ['#f4f4f8', '#ffffff', '#23252f', '#23252f'],
				raccoon: ['#8d8796', '#eceef4', '#2f2c38', '#2f2c38'],
				bird: ['#3f8f5a', '#eceef4', '#23252f', '#f2a02e'],
				scales: ['#4f9a6a', '#e8f0b8', '#2a5a44', '#4f9a6a'],
				panels: ['#c9ccd6', '#5b6480', '#23252f', '#3b3f4e'],
				plain: ['#8a5a3a', '#e8c4a0', '#4a2c20', '#4a2c20'],
				gradient: ['#b98ad0', '#f6e4ff', '#5a3a8a', '#5a3a8a'],
			})[k] || ['#e8973a', '#fff2e0', '#4a2c20', '#fff2e0'],
	});
	BUILD.coat = (c, J, C, cfg) => {
		cfg.coat = { s: c.s, c: c.c, o: E.read(c) };
	};
}
{
	const E = fromEngine(HEADFORMS);
	const S = slot(
		'headform',
		'animal',
		'Head',
		['Nose', 'Mouth inside', 'Second fur', 'Detail'],
		label(HEADFORMS),
		E.opts,
		{ c: ['#2a262c', '#8a3a44', '#f4f1ea', '#2a262c'] },
	);
	Object.assign(S, {
		odd: 1,
		rare: 0.2,
		zoom: 'head',
		names: {
			duck: ['Beak', 'Mouth inside', 'Underside', 'Eye rim'],
			crow: ['Beak', 'Mouth inside', 'Underside', 'Eye rim'],
			eagle: ['Beak', 'Mouth inside', 'Underside', 'Eye rim'],
			critter: ['Nose', 'Mouth inside', 'Forelock', 'Detail'],
		},
		sug: (k, C) =>
			({
				duck: ['#f2a02e', '#c86a4a', '#d9862a', '#2a262c'],
				crow: ['#e8e0cc', '#8a3a44', '#c9bfa8', '#2a262c'],
				eagle: ['#f2b23a', '#8a3a44', '#d9962a', '#2a262c'],
				cat: ['#e8707a', '#a83a4a', '#fff2e0', '#2a262c'],
				rabbit: ['#e8707a', '#a83a4a', '#ffffff', '#2a262c'],
				critter: ['#3a2a2c', '#c8505a', C.coat.s !== 'none' ? C.coat.c[0] : '#e8973a', '#2a262c'],
			})[k] || ['#2a262c', '#8a3a44', '#f4f1ea', '#2a262c'],
	});
	BUILD.headform = (c, J, C, cfg) => {
		const o = E.read(c);
		if ((C.neck.s !== 'none' && C.neck.s !== 'choker') || C.cape.s !== 'none') o.neck = 0;
		if (c.s === 'critter' && (layered(C) || C.hair.s !== 'none' || C.hat.s !== 'none')) o.front = 'none';
		if (
			c.s === 'mix' &&
			(C.strands ||
				!/^(none|shaved|buzz|crest|crestfeathers|pixel|pixellong|mohawk|cornrows|cornrowslong)$/.test(
					C.backhair.s,
				))
		)
			o.top = 0;
		/* hair over the crown: its fur would poke through */ cfg.headform = { s: c.s, c: c.c, o };
	};
}

for (const [id, tab, n, g, d, zoom] of [
	[
		'harness',
		'top',
		'Straps and braces',
		'chest',
		['#23252f', '#5b6070', '#15161d', '#ff5a3c', '#d4d8e4'],
		'chest',
	],
	[
		'waistlay',
		'legs',
		'Round the waist',
		'waist',
		['#2f7f86', '#ffd21f', '#1c4a50', '#ff5a3c', '#d4d8e4'],
		'legs',
	],
	[
		'overskirt',
		'legs',
		'Over the skirt',
		'over',
		['#2a2d36', '#5b6070', '#15161d', '#ff5a3c', '#d4d8e4'],
		'legs',
	],
	[
		'overskirt2',
		'legs',
		'Over the skirt, second',
		'over',
		['#2a2d36', '#5b6070', '#15161d', '#ff5a3c', '#d4d8e4'],
		'legs',
	],
	[
		'tailbelt',
		'animal',
		'Round the tail',
		'tail',
		['#8a5a34', '#4a3020', '#2a1c14', '#ff5a3c', '#e2c06a'],
		'full',
	],
	['legstrap', 'legs', 'Straps', 'straps', ['#23252f', '#5b6070', '#15161d', '#ff5a3c', '#d4d8e4'], 'legs'],
	['legwear', 'legs', 'Leg wear', 'legs', ['#3a3d4a', '#ff5a3c', '#23252f', '#ffd21f', '#d4d8e4'], 'legs'],
]) {
	const T = TRIM[g] || {};
	const E = fromEngine(T);
	Object.assign(slot(id, tab, n, ['Main', 'Trim', 'Lining', 'Accent', 'Metal'], label(T), E.opts, { c: d }), {
		rare: id === 'overskirt2' ? 0.02 : 0.1,
		zoom,
		sug: (k, C) => {
			const c = T[k]?.c;
			if (!c || !/legstrap|harness|waistlay/.test(id) || !C) return c;
			const on = (id === 'harness' ? (C.outer.s !== 'none' ? C.outer : C.top) : C.legs).c[0];
			const L = h =>
				parseInt(h.slice(1, 3), 16) * 0.3 +
				parseInt(h.slice(3, 5), 16) * 0.59 +
				parseInt(h.slice(5, 7), 16) * 0.11;
			return Math.abs(L(on) - L(c[0])) < 45 ? [L(on) < 100 ? '#a9793f' : '#23252f', ...c.slice(1)] : c;
		},
	});
	BUILD[id] = (c, J) => ({
		gear: [
			{
				key: id,
				make: j =>
					[]
						.concat(T[c.s].make(j, { ...E.read(c), slot: id }))
						.filter(Boolean)
						.map(q => ({ ...q, key: id })),
			},
		],
		look: {
			[id]: {
				dye: six(c.c, [0, 1, 2, 1, 3, 4]),
				fn: WEARFN,
				design: DESIGN.wear(J, { arms: 0 }),
				key: 'wear-extra',
				emit: 0,
			},
		},
	});
}
{
	const id = 'apron';
	const T = COVERS.apron;
	const E = fromEngine(T);
	const S = Object.assign(
		slot(id, 'legs', 'Apron', ['Main', 'Trim', 'Lining', 'Accent', 'Metal'], label(T), E.opts, {
			c: ['#ffffff', '#eceaf2', '#d3cfdd', '#ffffff', '#c9ccd6'],
		}),
		{ rare: 0.06, zoom: 'legs', sug: k => T[k]?.c },
	);
	BUILD[id] = (c, J) => ({
		gear: [
			{
				key: id,
				make: j =>
					[]
						.concat(T[c.s].make(j, E.read(c)))
						.filter(Boolean)
						.map(q => ({ ...q, key: id })),
			},
		],
		look: {
			[id]: drawn(S, c, J, {
				dye: six(c.c, [0, 1, 2, 1, 3, 4]),
				fn: WEARFN,
				design: DESIGN.wear(J, { arms: 0 }),
				key: 'wear-extra',
				emit: 0,
			}),
		},
	});
}
of('harness').retired = ['cape']; // the one-shoulder cape is a cape now; whoever wears the old one keeps it
// The capes: new cuts for all but the two hooded ones
{
	const S = of('cape');
	const T = COVERS.cape;
	const old = BUILD.cape;
	const all = Object.keys(T);
	S.styles.open = ['Open capelet'];
	S.styles.one = ['One-shoulder'];
	Object.assign(S.tags, { open: ['Cute', 'Fantasy'], one: ['Smart', 'Fantasy'] });
	S.opts.find(o => o.k === 'trim').for = all.filter(k => k !== 'torn');
	for (const o of [
		Object.assign(rng('shoulder', 'Shoulders'), { for: all }),
		Object.assign(
			pick('side', 'Side', [
				['left', 'Left'],
				['right', 'Right'],
			]),
			{ for: ['one'] },
		),
	]) {
		S.opts.push(o);
		S.def.o[o.k] = o.d;
	}
	BUILD.cape = (c, J, ...r) =>
		!T[c.s]
			? old(c, J, ...r)
			: {
					gear: [
						{
							key: 'cape',
							make: j =>
								[]
									.concat(
										T[c.s].make(j, {
											len: c.o.len,
											size: c.o.size,
											shoulder: c.o.shoulder,
											side: c.o.side,
											trim: c.s === 'torn' ? 'ragged' : c.o.trim,
											...(c.s === 'hoodup' ? hoodO(c.o) : {}),
										}),
									)
									.filter(Boolean)
									.map(q => ({ ...q, key: 'cape' })),
						},
					],
					look: {
						cape: drawn(S, c, J, {
							dye: six(c.c, [0, 3, 1, 3, 2, 2]),
							fn: WEARFN,
							design: DESIGN.wear(J, { arms: 0 }),
							key: 'wear-extra',
							emit: 0,
						}),
					},
				};
}

{
	const S = of('shoes');
	const X2 = Object.fromEntries(
		Object.entries(FOOTWEAR2).map(([k, q]) => [
			k,
			{ ...q, opts: Object.fromEntries(Object.entries(q.opts || {}).map(([o, v]) => ['x' + o, v])) },
		]),
	);
	const E = fromEngine(X2);
	const old = BUILD.shoes;
	const sug = S.sug;
	const first = Object.keys(S.styles);
	Object.assign(S.styles, label(FOOTWEAR2));
	for (const o of S.opts) o.for ||= first.filter(k => k !== 'none');
	for (const o of E.opts) {
		S.opts.push(o);
		S.def.o[o.k] = o.d;
	}
	S.sug = k => FOOTWEAR2[k]?.c || sug(k);
	BUILD.shoes = (c, J, ...r) => {
		const q = FOOTWEAR2[c.s];
		if (!q) return old(c, J, ...r);
		const o = Object.fromEntries(Object.entries(E.read(c)).map(([k, v]) => [k.slice(1), v]));
		return {
			gear: [
				{
					key: 'shoes',
					make: j =>
						[]
							.concat(q.make(j, o))
							.filter(Boolean)
							.map(p => ({ ...p, key: 'shoes' })),
				},
			],
			look: {
				shoes: { dye: c.c, fn: WEARFN, design: DESIGN.wear(J, { leg: 1 }), key: 'wear-shoes', emit: 0 },
			},
		};
	};
}
// Armour sets, folk, tech, work and floating pieces. Glow is the accent colour
for (const [id, tab, n, g, d, zoom, em, more] of [
	['chestplate', 'top', 'Chest armour', 'chestplate', 0, 'chest', 0],
	['shoulderplate', 'top', 'Shoulder armour', 'shoulderplate', 0, 'chest', 0],
	['armplate', 'top', 'Arm armour', 'armplate', 0, 'chest', 0],
	['waistplate', 'legs', 'Waist armour', 'waistplate', 0, 'legs', 0],
	['shinplate', 'legs', 'Shin armour', 'shinplate', 0, 'legs', 0],
	['folk', 'top', 'Folk pieces', 'folk', 0, 'chest', 0],
	['tech', 'top', 'Tech pieces', 'tech', 0, 'chest', 0.8],
	['work', 'top', 'Work and sport', 'work', 0, 'chest', 0],
	['floating', 'top', 'Floating', 'floating', 0, 'full', 0.8],
]) {
	const T = OUTFITS2[g] || {};
	const E = fromEngine(T);
	Object.assign(
		slot(id, tab, n, ['Main', 'Trim', 'Lining', 'Accent', 'Metal'], label(T), E.opts, {
			c: ['#a9b0c4', '#5b6480', '#3a3f50', '#3ce0ff', '#d4d8e4'],
		}),
		{ rare: 0.06, zoom, sug: k => T[k]?.c },
	);
	BUILD[id] = (c, J) => ({
		gear: [
			{
				key: id,
				make: j =>
					[]
						.concat(T[c.s].make(j, E.read(c)))
						.filter(Boolean)
						.map(q => ({ ...q, key: id })),
			},
		],
		look: {
			[id]: {
				dye: six(c.c, [0, 1, 2, 1, 3, 4]),
				fn: WEARFN,
				design: DESIGN.wear(J, { arms: 0 }),
				key: 'wear-extra',
				emit: em || (c.s === 'shell' ? 0.8 : 0),
			},
		},
	});
}

for (const { id, n, map } of KITSLOTS) {
	const E = fromEngine(map);
	const first = Object.values(map).reduce((a, b) => (b.cols.length > a.cols.length ? b : a));
	Object.assign(slot(id, 'animal', n, first.cols, label(map), E.opts, { c: first.c }), {
		odd: 1,
		rare: 0.1,
		zoom: 'head',
		sug: k => map[k]?.c,
		names: Object.fromEntries(Object.entries(map).map(([k, q]) => [k, q.cols])),
	});
	KITREAD[id] = E.read;
}
// Necklaces, watches, gloves, badges, packs: same format, same rule
for (const [id, tab, n, g, d, zoom, more] of [
	['necklace', 'top', 'Necklace', 'neck', ['#ffd98a', '#5b6070', '#23252f', '#ff5a3c', '#d4d8e4'], 'chest'],
	['wrist', 'top', 'Wrists', 'wrist', ['#23252f', '#ffd21f', '#15161d', '#3ce0d0', '#d4d8e4'], 'chest'],
	['handwear', 'top', 'Hands', 'hands', ['#eceaf2', '#5b6070', '#23252f', '#ff5a3c', '#ffd98a'], 'chest'],
	[
		'clipped',
		'top',
		'Pins and charms',
		'clipped',
		['#ff5a3c', '#ffd21f', '#23252f', '#3ce0d0', '#d4d8e4'],
		'chest',
	],
	[
		'backpiece',
		'top',
		'On the back',
		'back',
		['#5b6070', '#ff5a3c', '#23252f', '#3ce0ff', '#d4d8e4'],
		'full',
		{ rear: 1 },
	],
]) {
	const T = TRINKETS[g] || {};
	const E = fromEngine(T);
	Object.assign(slot(id, tab, n, ['Main', 'Trim', 'Lining', 'Accent', 'Metal'], label(T), E.opts, { c: d }), {
		rare: 0.08,
		zoom,
		sug: k => T[k]?.c,
		...more,
	});
	BUILD[id] = (c, J) => ({
		gear: [
			{
				key: id,
				make: j =>
					[]
						.concat(T[c.s].make(j, E.read(c)))
						.filter(Boolean)
						.map(q => ({ ...q, key: id })),
			},
		],
		look: {
			[id]: {
				dye: six(c.c, [0, 1, 2, 1, 3, 4]),
				fn: WEARFN,
				design: DESIGN.wear(J, { arms: 0 }),
				key: 'wear-extra',
				emit: 0,
			},
		},
	});
}
const PAWC = { c: ['#26222a', '#e88a94', '#e0a040'] };
Object.assign(
	slot(
		'pawhands',
		'animal',
		'Paw hands',
		['Claws', 'Pads', 'Detail'],
		{ paw: ['Paws'], claw: ['Claws'] },
		[rng('size', 'Size')],
		PAWC,
	),
	{ odd: 1, rare: 0.12, zoom: 'chest' },
);
Object.assign(
	slot(
		'pawfeet',
		'animal',
		'Animal feet',
		['Claws', 'Pads', 'Hoof or bird foot'],
		{ paw: ['Paws'], digi: ['Animal legs'], hoof: ['Hooves'], bird: ['Bird feet'] },
		[rng('size', 'Size')],
		PAWC,
	),
	{ odd: 1, rare: 0.08, zoom: 'legs' },
);
BUILD.pawhands = (c, J, C, cfg) => {
	cfg.paws = { ...cfg.paws, hands: c.s, c: c.c, o: { ...cfg.paws?.o, size: c.o.size } };
};
BUILD.pawfeet = (c, J, C, cfg) => {
	cfg.paws = { ...cfg.paws, feet: c.s, c: cfg.paws?.c || c.c, o: { size: c.o.size, ...cfg.paws?.o } };
};
// worn on the head
Object.assign(HEADWEAR, HEADWEAR2);
const wear = (id, where, name, cols, opts, more, skip = []) => {
	const L = Object.fromEntries(
		Object.entries(HEADWEAR)
			.filter(([k, q]) => q.slot === where && !skip.includes(k))
			.map(([k, q]) => [k, [q.n]]),
	);
	const s = slot(id, 'head', name, cols, L, opts, {
		...(more.ink ? { d: 1 } : {}),
		c: cols.map((_, i) => ['#23252f', '#eceaf2', '#ff5a3c', '#5b6070', '#c8ff3a', '#d4d8e4'][i]),
	});
	s.sug = k => HEADWEAR[k]?.c && cols.map((_, i) => HEADWEAR[k].c[i] || HEADWEAR[k].c[0]);
	Object.assign(s, more);
	BUILD[id] = (c, J0) => {
		const q = HEADWEAR[c.s];
		return {
			gear: [
				{
					key: id,
					press: seatPress(q.press, c.o),
					replaces: q.replaces,
					make: (J, B) =>
						seated([].concat(q.make(J, B, c.o)), J, B, c.o, id).map(p => ({
							...p,
							key: id,
							...(s.ink && p.look?.design && !p.look.decal && p.look.alpha === undefined
								? {
										look: {
											...p.look,
											design: p.look.design + inkGLSL(area(s.ink, J)),
											key: p.look.key + '-ink-' + s.ink,
										},
									}
								: {}),
						})),
				},
			],
			look: {
				[id]: drawn(s, c, J0, {
					dye: [...c.c, ...Array(6 - c.c.length).fill(c.c[c.c.length - 1])],
					design: DESIGN.gear(),
					key: 'gear',
					emit: /halo|phones|screen/.test(c.s) ? 0.9 : 0,
				}),
			},
		};
	};
	return s;
};
const SIX = ['Main', 'Second', 'Accent', 'Dark parts', 'Glow or lens', 'Metal'];
wear(
	'hat',
	'hat',
	'Hats',
	SIX,
	[
		Object.assign(rng('size', 'Size'), { for: Object.keys(HEADWEAR2) }),
		Object.assign(
			pick(
				'frill',
				'Ruffle',
				[
					['', 'Small'],
					['full', 'Full'],
				],
				'',
			),
			{ for: ['maid'] },
		),
	],
	{ ink: 'hat', rare: 0.3 },
	['halo'],
);
wear(
	'glasses',
	'eyes',
	'Eyewear',
	SIX,
	[Object.assign(rng('size', 'Size'), { for: Object.keys(HEADWEAR2) })],
	{ rare: 0.25 },
);
wear('mask', 'mouth', 'Masks', SIX, [], { rare: 0.12 });
wear(
	'rings',
	'ears',
	'Earrings',
	SIX,
	[
		Object.assign(
			pick(
				'single',
				'Which ear',
				[
					[0, 'Both'],
					[1, 'Left'],
					[-1, 'Right'],
				],
				0,
			),
			{ for: Object.keys(HEADWEAR2) },
		),
		Object.assign(rng('size', 'Size'), { for: Object.keys(HEADWEAR2) }),
	],
	{ rare: 0.3 },
);
wear(
	'clips',
	'clip',
	'Hair pieces',
	SIX,
	[
		Object.assign(
			pick(
				'side',
				'Which side',
				[
					[1, 'Left'],
					[-1, 'Right'],
				],
				1,
			),
			{ for: Object.keys(HEADWEAR2) },
		),
		Object.assign(rng('size', 'Size'), { for: Object.keys(HEADWEAR2) }),
	],
	{ rare: 0.25 },
);

HEADWEAR.own = { n: 'Own', slot: 'hat', make: makeOwnHat };
{
	const S = of('hat');
	const old = BUILD.hat;
	const first = Object.keys(S.styles).filter(k => k !== 'none');
	const shut = first.filter(k => HEADWEAR[k]?.press?.r.y < 0.19);
	const add = o => {
		S.opts.push(o);
		S.def.o[o.k] = o.d;
	};
	const own = o => {
		o.for = ['own'];
		add(o);
	};
	S.styles.own = ['Own'];
	for (const o of S.opts) {
		o.for ||= first;
		if (o.k === 'size' && !o.for.includes('own')) o.for = [...o.for, 'own'];
	}
	own(
		Object.assign(
			pick(
				'from',
				'Start from',
				[['', 'As it is'], ...Object.entries(STARTS).map(([k, q]) => [k, q[0]])],
				'',
			),
			{ sets: Object.fromEntries(Object.entries(STARTS).map(([k, q]) => [k, { ...REST, ...q[1] }])) },
		),
	);
	for (const [k, n, lo] of [
		['hgt', 'Height', 0],
		['top', 'Pointed to flat'],
		['wide', 'Width at the top'],
		['puff', 'How full', 0],
		['dent', 'Crease on top', 0],
		['flop', 'Falls over', 0],
		['lean', 'Falls to the side'],
		['back', 'Falls to the back'],
		['low', 'Down over the neck', 0],
		['face', 'Open round the face'],
		['tilt', 'Tilt to the side'],
		['nod', 'Tilt to the front'],
		['bf', 'Brim in front', 0],
		['bs', 'Brim at the sides', 0],
		['bb', 'Brim behind', 0],
		['uf', 'Front up or down'],
		['us', 'Sides up or down'],
		['ub', 'Back up or down'],
	])
		own(rng(k, n, STARTS.cap[1][k] || 0, lo ?? -1));
	own(
		Object.assign(
			pick(
				'folds',
				'Folded',
				[
					[0, 'No'],
					[2, 'Two corners'],
					[3, 'Three corners'],
					[4, 'Four corners'],
				],
				0,
			),
			{
				sets: {
					0: { folds: 0 },
					2: { folds: 2, fold: 0.8 },
					3: { folds: 3, fold: 0.8 },
					4: { folds: 4, fold: 0.8 },
				},
				show: { hgt: 0.06, bf: 0.55, bs: 0.55, bb: 0.55 },
			},
		),
	);
	own(Object.assign(rng('fold', 'How high it is folded', 0, 0), { on: ['folds', [2, 3, 4]] }));
	own(rng('cut', 'Notch in front', 0, 0));
	own(rng('band', 'Band', STARTS.cap[1].band, 0));
	add(
		Object.assign(
			pick(
				'ears',
				'Ears',
				[
					['', 'Through the hat'],
					['under', 'Under the hat'],
				],
				'',
			),
			{ for: [...shut, 'own'] },
		),
	);
	BUILD.hat = (c, J, ...r) => {
		const q = old(c, J, ...r);
		const g = q.gear[0];
		if (c.s === 'own') g.press = pressOf(c.o);
		if (c.o.ears === 'under' && (c.s === 'own' || shut.includes(c.s))) g.under = 1;
		return q;
	};
	const was = S.sug;
	S.sug = (k, C) =>
		k === 'own' ? ['#3b4a6b', '#e9e2d0', '#ff7a4a', '#27324a', '#ffd21f', '#d4d8e4'] : was?.(k, C);
}
// A plain shape for a head
Object.assign(
	slot(
		'wholehead',
		'face',
		'Head shape',
		['Head', 'Neck'],
		Object.fromEntries(Object.entries(SHAPES).map(([k, q]) => [k, [q.n]])),
		[
			rng('size', 'Size'),
			rng('wide', 'Width'),
			rng('tall', 'Height'),
			rng('deep', 'Depth'),
			rng('round', 'Roundness'),
			rng('taper', 'Wider at the top'),
			...[
				['chin', 'Chin, square to pointed'],
				['cheeks', 'Cheeks'],
				['brow', 'Brow'],
				['ridge', 'Ridge down the middle'],
			].map(([k, n]) => Object.assign(rng(k, n), { for: ['face'] })),
		],
		{ d: 1, c: ['#eceef4', '#3a3d4a'] },
	),
	{ ink: 'wholehead', first: 1, rare: 0, zoom: 'head', sug: (k, C) => [C.skin.c[0], C.skin.c[0]] },
);
// What shines on it
const LIT = o => ({ ink: null, rare: 0, zoom: 'head', first: 1, ...o });
const named = q => Object.fromEntries(Object.entries(q).map(([k, n]) => [k, [n]]));
Object.assign(
	slot(
		'hscreen',
		'face',
		'Screen',
		['Screen', 'Rim'],
		named(SCREENS),
		[
			rng('size', 'Size'),
			rng('wide', 'Width'),
			rng('tall', 'Height'),
			rng('high', 'Higher'),
			rng('round', 'Roundness'),
			rng('rim', 'Rim'),
			tog('lines', 'Screen lines'),
		],
		{ c: ['#14161f', '#5b6076'] },
	),
	LIT(),
);
Object.assign(
	slot(
		'heyes',
		'face',
		'Lit eyes',
		['Light', 'Middle'],
		named(LITEYES),
		[
			tog('one', 'Only one eye'),
			tog('still', 'Always the same'),
			rng('size', 'Size'),
			rng('wide', 'Width'),
			rng('tall', 'Height'),
			Object.assign(rng('gap', 'Further apart'), { for: Object.keys(LITEYES).filter(k => k !== 'visor') }),
			rng('high', 'Higher'),
			rng('tilt', 'Tilt'),
			rng('glow', 'Glow'),
		],
		{ c: ['#ffb52e', '#fff3c4'] },
	),
	LIT(),
);
Object.assign(
	slot(
		'hmouth',
		'face',
		'Lit mouth',
		['Light'],
		named(LITMOUTHS),
		[
			tog('still', 'Always the same'),
			rng('size', 'Size'),
			rng('wide', 'Width'),
			rng('high', 'Higher'),
			rng('glow', 'Glow'),
		],
		{ c: ['#ffb52e'] },
	),
	LIT(),
);
const litHead = (q, C, J) => {
	const w = C.wholehead;
	const p = id => (C[id] && C[id].s !== 'none' ? [C[id].s, C[id].o] : null);
	const S = p('hscreen');
	const E = p('heyes');
	const M = p('hmouth');
	if (!S && !E && !M) return q;
	const m = headSize(J, w.s, w.o);
	const L = q.look.wholehead;
	const col = (id, i) => C[id].c[i];
	const k = m.w / 0.13;
	return {
		...q,
		look: {
			wholehead: {
				...L,
				dye: [
					w.c[0],
					w.c[1],
					col('hscreen', 0),
					col('hscreen', 1),
					col('heyes', 0),
					col('heyes', 1),
					col('hmouth', 0),
				],
				fn: LIVEFN,
				design:
					L.design +
					liveGLSL(
						{ screen: S, eyes: E, mouth: M },
						{ y: m.c[1] - (0.025 * m.h) / 0.13, z: m.c[2], w: w.s === 'face' ? Math.min(1.15, k) : k },
					),
				key: L.key + '-lit',
			},
		},
	};
};
BUILD.wholehead = (c, J, C) => litHead(headOnly(c, J), C, J);
const headOnly = (c, J) => ({
	gear: [
		{
			key: 'wholehead',
			replaces: 'face',
			surface: j => surfaceOf(j, c.s, c.o),
			make: j => [shapeHead(j, c.s, c.o)],
		},
	],
	look: {
		wholehead: inked('wholehead', c, J, {
			dye: [c.c[0], c.c[1]],
			design: '{ int ri = int(vG + .5); c = uC[ri]; }',
			key: 'shape',
		}),
	},
});
{
	const S = of('tail');
	S.opts.push(Object.assign(tog('roll', 'Drawing goes round the tail'), { for: [] }));
	S.def.o.roll = 0;
}

{
	const SEE = {
		cape: null,
		legs: SK,
		top: ['dress', 'longdress', 'widedress', 'pinafore', 'tunic'],
		outer: ['kimono', 'yukata', 'lab', 'officer', 'robe', 'coat', 'trench'],
	};
	for (const id in SEE) {
		const S = of(id);
		const old = BUILD[id];
		const can = SEE[id] || Object.keys(S.styles).filter(k => k !== 'none');
		let F = S.opts.find(o => o.k === 'mat');
		if (!F) {
			F = pick('mat', 'Fabric', [FABRICS[0], FABRICS.find(f => f[0] === 'sheer')], 'cotton');
			S.opts.push(F);
			S.def.o.mat = 'cotton';
		}
		F.only = { sheer: can };
		S.opts.splice(
			S.opts.indexOf(F) + 1,
			0,
			Object.assign(rng('see', 'How much shows through', 0.5, 0), { for: can, on: ['mat', ['sheer']] }),
		);
		S.def.o.see = 0.5;
		BUILD[id] = (c, J, ...r) => {
			const q = old(c, J, ...r);
			if (!q || c.o.mat !== 'sheer' || !can.includes(c.s)) return q;
			const y = id === 'cape' || id === 'legs' ? 9 : J[H('C_Spine')][1];
			const L = q.look[id];
			const glass = [y, 0.84 - 0.66 * (c.o.see ?? 0.5)];
			return {
				...q,
				gear: q.gear.map(g =>
					g.key !== id
						? g
						: {
								...g,
								make: j =>
									[]
										.concat(g.make(j))
										.filter(Boolean)
										.map(p => ({ ...p, glassY: y })),
							},
				),
				look: {
					...q.look,
					[id]: {
						...L,
						alpha: 'BLEND',
						glass,
						design: L.design + GLASS(glass),
						key: L.key + '-sheer',
						...(L.det ? {} : { det: [0, 0, 8, 0] }),
					},
				},
			};
		};
	}
}
{
	const AMOUNT = (k, on, F) =>
		Object.assign(rng(k, 'How much shows through', 0.5, 0), { on: [on, [1]] }, F ? { for: F } : {});
	const clear = v => 0.9 - 0.7 * v;
	const through = (q, id, glass) => {
		const L = q.look[id];
		return {
			...q,
			gear: q.gear.map(g =>
				g.key !== id
					? g
					: {
							...g,
							make: j =>
								[]
									.concat(g.make(j))
									.filter(Boolean)
									.map(p => ({
										...p,
										glassY: Math.max(glass[0], p.glassY ?? -9),
										glassX: glass[2] - 0.035,
										glassL: glass[4] ?? 9,
									})),
						},
			),
			look: {
				...q.look,
				[id]: {
					...L,
					alpha: 'BLEND',
					glass,
					design: L.design + GLASS(glass),
					key: L.key + '-sheer',
					...(L.det ? {} : { det: [0, 0, 8, 0] }),
				},
			},
		};
	};
	for (const id of ['top', 'outer']) {
		const S = of(id);
		const at = S.opts.findIndex(o => o.k === 'slv');
		const F = [...S.opts[at].for, ...(id === 'top' ? ['dress', 'widedress', 'longdress'] : [])];
		const old = BUILD[id];
		S.opts.splice(
			at + 1,
			0,
			Object.assign(tog('slg', 'Sheer sleeves'), { for: F }),
			AMOUNT('slsee', 'slg', F),
		);
		S.def.o.slg = 0;
		S.def.o.slsee = 0.5;
		BUILD[id] = (c, J, ...r) => {
			const q = old(c, J, ...r);
			const L = q?.look?.[id];
			if (!L || !c.o.slg || !F.includes(c.s) || !q.gear.some(g => g.key === id)) return q;
			const g = L.glass || [-9, 1];
			const cut = L.glass
				? {
						...q,
						look: {
							...q.look,
							[id]: { ...L, design: L.design.replace(GLASS(g), ''), key: L.key.replace('-sheer', '') },
						},
					}
				: q;
			return through(cut, id, [
				g[0],
				g[1],
				J[H('L_UpperArm')][0] + 0.03,
				clear(c.o.slsee ?? 0.5),
				J[H('C_Spine')][1] + 0.03,
			]);
		};
	}
	for (const id of ['sleeves', 'apron']) {
		const S = of(id);
		const old = BUILD[id];
		S.opts.push(tog('sheer', 'Sheer'), AMOUNT('see', 'sheer'));
		S.def.o.sheer = 0;
		S.def.o.see = 0.5;
		BUILD[id] = (c, J, ...r) => {
			const q = old(c, J, ...r);
			return q?.look?.[id] && c.o.sheer ? through(q, id, [9, clear(c.o.see ?? 0.5), 99]) : q;
		};
	}
}
for (const s of SLOTS) if (['top', 'legs', 'shoes', 'hair'].includes(s.id)) s.must = 1;
// Pairs that may differ left and right (z/sides.js)
{
	const LAB = [
		['rz', 'Tilt to one side'],
		['rx', 'Tilt to the front or back'],
		['ry', 'Turn'],
		['my', 'Higher or lower'],
		['mz', 'To the front or back'],
		['mx', 'To one side'],
		['scl', 'Overall size'],
	];
	for (const id of ['hat', 'glasses', 'mask']) {
		const S = of(id);
		for (const [k, n] of LAB) {
			const o = rng(k, n);
			o.far = [-3, 3];
			if (id === 'hat') o.for = Object.keys(S.styles).filter(s => s !== 'none' && s !== 'own');
			S.opts.push(o);
			S.def.o[k] = 0;
		}
	}
	const G = of('glasses');
	G.opts.push(
		Object.assign(tog('mir', 'On the other eye'), {
			for: ['eyepatch', 'onelens', 'monocle'].filter(k => G.styles[k]),
		}),
	);
	G.def.o.mir = 0;
}
{
	const HAIRFAR = {
		len: [-1.6, 4],
		vol: [-1.6, 4],
		curl: [-2, 3],
		spike: [-1, 4],
		thick: [-1.4, 3],
		size: [-1.6, 4],
		up: [-2, 3],
		turn: [-3, 3],
		split: [-1.2, 3],
		slant: [-3, 3],
		stand: [0, 3],
	};
	for (const id of ['fringe', 'sidelocks', 'backhair', 'hx1', 'hx2', 'hx3'])
		for (const o of of(id).opts) if (o.t === 'rng' && HAIRFAR[o.k]) o.far = HAIRFAR[o.k];
}
// Ears, horns, tails and wings go on far beyond the usual ends, and stand wherever they are put
{
	const S = of('tail');
	const all = Object.keys(S.styles).filter(k => !/^(none|own|puff|bird|twotails|ninetails)$/.test(k));
	const fur = ['wolf', 'fox', 'raccoon', 'dipped', 'ragged', 'horse', 'lion', 'squirrel', 'bob'].filter(
		k => S.styles[k],
	);
	for (const [o, F] of [
		[rng('tuft', 'Shagginess'), fur],
		[rng('aside', 'To one side'), all],
		[rng('rise', 'Higher or lower'), all],
		[
			pick(
				'many',
				'How many',
				[
					['1', 'One'],
					['2', 'Two'],
					['3', 'Three'],
					['5', 'Five'],
					['7', 'Seven'],
					['9', 'Nine'],
				],
				'1',
			),
			[...all, 'own'],
		],
		[
			Object.assign(rng('apart', 'How far apart'), { on: ['many', ['2', '3', '5', '7', '9']] }),
			[...all, 'own'],
		],
	]) {
		o.for = F;
		S.opts.push(o);
		S.def.o[o.k] = o.d;
	}
}
{
	const FARS = {
		tuft: [-1, 3],
		aside: [-2.5, 2.5],
		rise: [-2, 3],
		apart: [-1.3, 2.5],
		size: [-4, 5],
		len: [-4, 6],
		fat: [-3, 5],
		fluff: [-2, 4],
		droop: [-2, 3],
		pos: [-3, 2.5],
		tilt: [-4, 3],
		turn: [-3, 3],
		spread: [-3, 3],
		curl: [-3, 3],
		tip: [-1, 3],
		fore: [-2.5, 2.5],
		lift: [-2, 4],
		pitch: [-3, 3],
		high: [-2, 2],
		torn: [-1, 2],
	};
	const more = (id, k, n, F) => {
		const S = of(id);
		S.opts.push(Object.assign(rng(k, n), F ? { for: F } : {}));
		S.def.o[k] = 0;
	};
	const made = id => Object.keys(of(id).styles).filter(k => k !== 'none' && k !== 'own');
	for (const [k, n] of [
		['fore', 'To the front or back'],
		['lift', 'Off the head or into the hair'],
		['pitch', 'Nod to the front or back'],
	])
		more('ears', k, n, made('ears'));
	for (const [k, n] of [
		['high', 'Higher or lower'],
		['lift', 'Off the head or into the hair'],
	])
		more(
			'horns',
			k,
			n,
			made('horns').filter(k => k !== 'halo'),
		);
	for (const id of ['ears', 'horns', 'tail', 'wings', 'extras'])
		for (const o of of(id).opts)
			if (
				o.t === 'rng' &&
				FARS[o.k] &&
				!(o.for?.length === 1 && o.for[0] === 'own' && !/^(size|len|fat)$/.test(o.k))
			)
				o.far = o.lo === 0 ? [0, FARS[o.k][1]] : FARS[o.k];
}
{
	const PAIRS = {
		ears: 1,
		horns: Object.keys(of('horns').styles).filter(k => !/^(none|unicorn|halo)$/.test(k)),
		wings: 1,
		pawhands: 1,
		pawfeet: 1,
		shoes: 1,
		socks: ['warmers', 'wraps'],
		gloves: 1,
		shoulders: 1,
		bracers: 1,
		sleeves: 1,
		mecharm: 1,
		mechleg: 1,
		legstrap: 1,
		legwear: ['stockings', 'twotone', 'net', 'warmers', 'spats', 'greaves'],
		shoulderplate: 1,
		armplate: 1,
		shinplate: 1,
		wrist: 1,
		handwear: 1,
	};
	for (const id in PAIRS) {
		const s = of(id);
		if (!s) continue;
		s.pair = PAIRS[id];
		if (s.opts.some(o => o.k === 'side')) continue;
		s.cut = 1;
		s.opts.push(s.pair === 1 ? SIDES : { ...SIDES, for: s.pair });
		s.def.o.side = 'both';
	}
}
for (const id of ['cape', 'top', 'outer']) {
	const old = BUILD[id];
	BUILD[id] = (c, J, C, ...r) => {
		const q = old(c, J, C, ...r);
		if (q?.gear?.[0] && (id === 'cape' ? c.s === 'hoodup' : /hood/.test(c.s) && c.o.hood === 'up'))
			q.gear[0] = { ...q.gear[0], press: HOODPRESS };
		return q;
	};
}
export function start() {
	petit.on = true;
	X.personas = Object.keys(PERSONA);
	X.marks = Object.entries(MARKS).map(([k, v]) => [k, v[0]]);
	X.pupils = PUPILS;
	X.styles = EYESTYLES;
	X.shines = SHINES;
	X.features = FEATURES;
	X.eyenum = EYENUM;
	ready();
}
start();
import './species.js';

const hung = C =>
	C?.outer?.o?.worn === 'draped' &&
	C.outer.s !== 'none' &&
	!noSlv.includes(C.outer.s) &&
	!C.panels?.some(isTier);
{
	const wear = BUILD.outer;
	const cape = BUILD.cape;
	BUILD.outer = (c, J, C, ...r) => {
		if (!hung(C)) return wear(c, J, C, ...r);
		const o = c.o;
		const sty = c.s === 'double' ? 'dbvest' : c.s;
		const col = LAPEL.includes(c.s)
			? { stand: 'stand', fold: 'fold', none: 'none' }[o.lapel] || (o.lapel ? 'lapel' : '')
			: '';
		return {
			gear: [
				{
					key: 'cape',
					make: j =>
						[]
							.concat(
								jacketCape(j, {
									size: o.size,
									trim: 'none',
									jacket: hungJacket(j, { s: sty, len: o.len, slv: o.slv, collar: col, ...sleeveSides(o) }),
								}),
							)
							.filter(Boolean)
							.map(q => ({ ...q, key: 'cape' })),
				},
			],
			look: {
				cape: {
					dye: c.c,
					fn: WEARFN,
					design: DESIGN.wear(J, { arms: 0, pat: o.pat, size: o.ps, fade: o.fade }),
					key: 'wear-hung' + (o.pat || ''),
					emit: 0,
				},
			},
		};
	};
	BUILD.cape = (c, J, C, ...r) => (hung(C) ? null : cape(c, J, C, ...r));
}
