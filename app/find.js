// Where every part lives on the page, how long lists are filtered, and the words people search for
import { SLOTS, FRAMES, SCENES, X, petit } from './catalog.js';
import { PERSONA } from '../z/life.js';
import { MARKS } from '../z/face.js';
import { CUTS, cutTags } from './haircuts.js';
import { skinItems, REPLACED } from './skinpages.js';

// tabs and the pages in them
export const TABS = [
	['body', 'Body'],
	['face', 'Face'],
	['hair', 'Hair'],
	['animal', 'Animal'],
	['head', 'Hats'],
	['top', 'Tops'],
	['legs', 'Legs'],
	['gear', 'Gear'],
	['vibe', 'Vibe'],
];
// tab: [[page, name, slots on it], ...]. Pages with several slots get a small switch at the top
const PAGES = {
	face: [['wholehead', 'Robot head', ['wholehead', 'hscreen', 'heyes', 'hmouth']]],
	hair: [
		['fringe', 'Front', ['fringe']],
		['sidelocks', 'Sides', ['sidelocks']],
		['backhair', 'Back', ['backhair']],
		['hx', 'Extras', ['hx1', 'hx2', 'hx3']],
		['hair', 'Full styles', ['hair']],
	],
	animal: [
		['ears', 'Ears', ['ears', 'sideears']],
		['horns', 'Horns', ['horns']],
		['tail', 'Tail', ['tail', 'tailbelt']],
		['wings', 'Wings', ['wings']],
		['headform', 'Head', ['headform']],
		['snout', 'Muzzle', ['muzzle', 'beak', 'nosetip', 'teeth', 'tongue', 'whiskers']],
		['fluff', 'Fluff', ['cheekfur', 'jowls', 'chinfur', 'browfur', 'forelock', 'mane', 'crest', 'gills']],
		['coat', 'Fur', ['coat']],
		['furmarks', 'Marks', ['furmark1', 'furmark2', 'furmark3', 'eyemark']],
		['paws', 'Paws', ['pawhands', 'pawfeet']],
		['extras', 'Extras', ['extras']],
	],
	head: [
		['hat', 'Hats', ['hat']],
		['glasses', 'Glasses', ['glasses']],
		['mask', 'Masks', ['mask']],
		['rings', 'Earrings', ['rings']],
		['clips', 'Hair clips', ['clips']],
	],
	top: [
		['top', 'Shirt', ['top']],
		['outer', 'Jacket', ['outer']],
		['sleeves', 'Sleeves', ['sleeves']],
		['neck', 'Neck', ['neck', 'necklace']],
		['cape', 'Cape', ['cape']],
		['harness', 'Straps', ['harness', 'braces']],
		['clipped', 'Pins', ['clipped']],
	],
	legs: [
		['legs', 'Bottoms', ['legs']],
		['shoes', 'Shoes', ['shoes']],
		['socks', 'Socks', ['socks']],
		['belt', 'Waist', ['belt', 'waistlay', 'overskirt', 'overskirt2']],
		['apron', 'Apron', ['apron']],
		['legstrap', 'Leg straps', ['legstrap', 'legwear']],
	],
	gear: [
		['gloves', 'Gloves', ['gloves', 'handwear']],
		['wrist', 'Wrists', ['wrist']],
		[
			'armour',
			'Armour',
			[
				'chestplate',
				'shoulderplate',
				'armplate',
				'waistplate',
				'shinplate',
				'armour',
				'shoulders',
				'bracers',
			],
		],
		['mech', 'Robot', ['mecharm', 'mechleg', 'tech']],
		['folk', 'Nature', ['folk']],
		['work', 'Work', ['work']],
		['floating', 'Floating', ['floating']],
		['back', 'Bags', ['back', 'backpiece']],
	],
};
export const PART = {
	wholehead: 'Shape',
	hscreen: 'Screen',
	heyes: 'Eyes',
	hmouth: 'Mouth',
	ears: 'Ears',
	sideears: 'Fan ears',
	muzzle: 'Muzzle',
	beak: 'Beak',
	nosetip: 'Nose',
	teeth: 'Teeth',
	tongue: 'Tongue',
	whiskers: 'Whiskers',
	cheekfur: 'Cheeks',
	jowls: 'Jowls',
	chinfur: 'Chin',
	browfur: 'Brow',
	forelock: 'Forelock',
	mane: 'Mane',
	crest: 'Crest',
	gills: 'Gills',
	furmark1: 'First',
	furmark2: 'Second',
	furmark3: 'Third',
	eyemark: 'Eyes',
	neck: 'Neckwear',
	necklace: 'Necklace',
	gloves: 'Gloves',
	handwear: 'Hands',
	back: 'Bags',
	backpiece: 'On the back',
	hx1: 'First',
	hx2: 'Second',
	hx3: 'Third',
	pawhands: 'Hands',
	pawfeet: 'Feet',
	chestplate: 'Chest',
	shoulderplate: 'Shoulders',
	armplate: 'Arms',
	waistplate: 'Waist',
	shinplate: 'Shins',
	armour: 'Rigs',
	shoulders: 'Pads',
	bracers: 'Guards',
	tech: 'Tech',
	mecharm: 'Arm',
	mechleg: 'Leg',
	belt: 'Belt',
	waistlay: 'Layers',
	overskirt: 'Over the skirt',
	overskirt2: 'Second one',
	tailbelt: 'Belts',
	harness: 'Straps',
	braces: 'Braces',
	legstrap: 'Straps',
	legwear: 'Covers',
};
// Names that say more than the ones the pieces were made with
const NAMES = {
	sleeves: {
		puff: 'Separate puffed sleeve',
		bell: 'Separate bell sleeve',
		plain: 'Separate sleeve',
		kimono: 'Separate wide sleeve',
	},
};
for (const id in NAMES) {
	const s = SLOTS.find(q => q.id === id);
	for (const k in NAMES[id]) if (s?.styles[k]) s.styles[k][0] = NAMES[id][k];
}
const has = id => {
	const s = SLOTS.find(q => q.id === id);
	return s && Object.keys(s.styles).length > 1;
};
let made = null; // a slot nobody placed above still shows up, on the tab it was given
export function pagesOf(tab) {
	if (!made) {
		const placed = new Set(Object.values(PAGES).flatMap(l => l.flatMap(p => p[2])));
		made = Object.fromEntries(
			TABS.map(([t]) => [
				t,
				(PAGES[t] || []).map(([id, n, l]) => ({ id, n, slots: l.filter(has) })).filter(p => p.slots.length),
			]),
		);
		for (const s of SLOTS)
			if (!placed.has(s.id) && has(s.id))
				(made[s.tab] || made[{ feet: 'legs' }[s.tab]] || made.gear).push({
					id: s.id,
					n: s.name,
					slots: [s.id],
				});
	}
	return made[tab] || [];
}
export const homeOf = slot => {
	for (const [t] of TABS) {
		const p = pagesOf(t).find(q => q.slots.includes(slot));
		if (p) return [t, p];
	}
	return null;
};

// filters
const by = o => {
	const r = {};
	for (const t in o) for (const k of o[t].split(' ')) (r[k] ||= []).push(t);
	return r;
};
const WILD =
	'wolf fox raccoon bear lynx deer lion tiger bigcat panda caracal redpanda leopard badger squirrel beaver bob crow eagle bird snake rat';
const PET = 'cat floppy folded dog bunny lop mouse rabbit horse goat puff shiba siamese cow bull duck';
const MYTH =
	'elf fin feather robot dragon devil shark scorpion twotails ninetails lizard critter scales gradient panels';
const beasts = by({ Pets: PET, Wild: WILD, Fantasy: MYTH });
const TAGS = {
	hair: by({
		Short: 'crop buzz pixie messy',
		Medium: 'bob buns',
		Long: 'long pigtails side',
		'Tied up': 'pigtails buns side',
		Straight: 'bob long buzz',
		Spiky: 'messy crop',
	}),
	fringe: by({
		Straight:
			'choppy sweptl sweptr blunt micro arch part sidepart mshape eyel eyer centre wispy slickside wet diagonal airy',
		Wavy: 'curtain wind quiff pomp',
		Curly: 'curly',
		Coils: 'coily',
		'Braids and locs': 'locs twists plaits',
		Spiky: 'spiky choppy',
		Parted: 'part sidepart curtain mshape centre plaits slickside',
		'Over an eye': 'eyel eyer locs diagonal',
		'Swept up': 'back pomp quiff wet slickside',
	}),
	sidelocks: by({
		Short: 'short chin tucked flick',
		Medium: 'curled hime coil uneven tendril',
		Long: 'long verylong braided plaits locs',
		Straight: 'short chin long verylong tucked uneven hime flick',
		Wavy: 'tendril',
		Curly: 'curled',
		Coils: 'coil',
		'Braids and locs': 'braided plaits locs',
	}),
	backhair: by({
		Short: 'tapered shaved buzz spiky undercut crest afro curltop cornrows locsshort mohawk messy wet',
		Medium: 'bob inverted wolf layered afrobig coils curlybob twists mullet windswept asym jelly',
		Long: 'straight wavy verylong mane bigcurls cornrowslong locs boxbraids hime jelly',
		Straight: 'tapered bob inverted layered straight verylong hime jelly asym wet',
		Wavy: 'wavy wolf mane mullet windswept',
		Curly: 'curltop curlybob bigcurls',
		Coils: 'afro afrobig coils',
		'Braids and locs': 'cornrows cornrowslong locs locsshort boxbraids twists crownbraid',
		Spiky: 'spiky crest mohawk messy',
		'Tied up': 'up low split crownbraid',
		Shaved: 'shaved buzz undercut mohawk curltop',
	}),
	hx: by({
		Ponytails: 'ponyhigh ponylow sidetail ribbontail curltail loctail braidtail halfup',
		Twintails: 'twinhigh twinlow curltwins buntails',
		Buns: 'bun buns topknot messybun buntails puff puffs loops ribbonloops',
		Curly: 'drills puff puffs curltail curltwins',
		'Braids and locs': 'braid braids fishtail sidebraid braidtail loctail',
		Small: 'ahoge tufts flicks topknot',
	}),
	legs: by({
		Trousers: 'straight slim baggy jogger cargo flare pyjama capri hakama dungarees',
		Shorts: 'shorts short',
		Skirts: 'pleats ruffle long slit mermaid',
	}),
	shoes: by({
		Trainers: 'sneakers hightop trainer',
		Boots: 'boot combat tall rain heelboot heeltall',
		Heels: 'heelboot heeltall pump',
		Open: 'slide sandal',
	}),
	top: by({ Dresses: 'dress longdress pinafore', Sleeveless: 'tank pinafore' }),
	neck: by({ Ties: 'tie loose bow ribbon cravat', Warm: 'scarf cowl fur shawl ruff' }),
	ears: beasts,
	tail: beasts,
	headform: beasts,
	coat: beasts,
};
export const tagsOf = (s, k) => [...new Set([...(TAGS[s.pics || s.id]?.[k] || []), ...(s.tags?.[k] || [])])];

// search
const SLOTWORDS = {
	hair: 'hairstyle haircut',
	fringe: 'hair bangs fringe',
	sidelocks: 'hair sides',
	backhair: 'hair back',
	hx: 'hair extra',
	top: 'shirt clothes',
	outer: 'jacket coat clothes',
	legs: 'bottoms trousers pants clothes',
	shoes: 'shoes footwear',
	socks: 'socks stockings nylon sheer',
	gloves: 'gloves hands',
	glasses: 'glasses eyewear',
	rings: 'earrings jewellery piercing',
	clips: 'hairclip hairpin',
	hat: 'hat headwear',
	mask: 'mask',
	back: 'bag',
	cape: 'cape cloak',
	headform: 'animal head furry',
	coat: 'fur furry pattern',
	pawhands: 'paws animal',
	pawfeet: 'paws animal feet',
	ears: 'ears animal',
	tail: 'tail animal',
	horns: 'horns',
	wings: 'wings',
	extras: 'animal',
	armour: 'armor armour metal',
	shoulders: 'armor armour pauldron',
	bracers: 'armor armour bracers',
	mecharm: 'robot machine prosthetic cyborg',
	mechleg: 'robot machine prosthetic cyborg',
	belt: 'belt',
	waistlay: 'waist',
	overskirt: 'chain chains keys garter strap pouch',
	overskirt2: 'chain chains keys garter strap pouch',
	tailbelt: 'tail belt ring cuff studs',
	apron: 'apron',
	legstrap: 'straps',
	harness: 'straps',
	braces: 'suspenders',
	wholehead: 'head object shape robot android',
	hscreen: 'robot visor face plate display tv',
	heyes: 'robot glowing eyes led',
	hmouth: 'robot glowing mouth led',
	sleeves: 'sleeves',
	neck: 'neck',
};
const ITEMWORDS = {
	'top.tank': 'tank top sleeveless',
	'top.sweater': 'jumper',
	'top.hoodie': 'hood',
	'top.ziphoodie': 'hood',
	'top.tee': 'tshirt',
	'outer.puffer': 'winter',
	'outer.robe': 'kimono wizard',
	'outer.denim': 'jeans',
	'legs.slim': 'jeans',
	'legs.straight': 'jeans',
	'legs.pyjama': 'pajamas',
	'legs.jogger': 'sweatpants',
	'legs.dungarees': 'overalls',
	'shoes.rain': 'wellies',
	'shoes.pump': 'high heels',
	'shoes.slide': 'slippers flip flops',
	'shoes.sneakers': 'trainers',
	'hx.twinhigh': 'pigtails bunches',
	'hx.twinlow': 'pigtails bunches',
	'hx.drills': 'ringlets curls',
	'hx.ahoge': 'antenna single strand',
	'hx.braid': 'plait',
	'hx.braids': 'plaits',
	'hx.buns': 'space buns',
	'hx.ponyhigh': 'pony ponytail',
	'hx.ponylow': 'pony ponytail',
	'hx.halfup': 'pony ponytail',
	'hx.sidetail': 'pony ponytail',
	'backhair.wavy': 'curly',
	'backhair.crest': 'mohawk',
	'backhair.mane': 'fluffy',
	'backhair.shaved': 'bald',
	'ears.floppy': 'puppy',
	'ears.folded': 'puppy',
	'ears.bunny': 'rabbit',
	'ears.wolf': 'dog',
	'tail.wolf': 'dog',
	'tail.fox': 'kitsune',
	'tail.ninetails': 'kitsune',
	'tail.twotails': 'kitsune',
	'ears.fox': 'kitsune',
	'tail.puff': 'rabbit',
	'headform.rabbit': 'bunny',
	'headform.lizard': 'reptile',
	'horns.halo': 'angel ring',
	'wings.feather': 'angel bird',
	'wings.bat': 'demon devil dragon',
	'wings.fairy': 'butterfly insect',
	'horns.small': 'demon',
	'horns.antennae': 'bug insect',
	'horns.antlers': 'deer',
	'glasses.shades': 'sunglasses',
	'glasses.roundshades': 'sunglasses',
	'glasses.eyepatch': 'pirate eyepatch eye patch',
	'hat.beanie': 'winter',
	'hat.witch': 'wizard',
	'hat.phones': 'music',
	'neck.phones': 'music',
	'mask.gaiter': 'bandana',
	'back.bow': 'ribbon',
	'cape.hoodup': 'hood',
	'cape.hooded': 'hood',
	'gloves.wraps': 'bandage',
	'handwear.half': 'gloves nails',
	'handwear.long': 'gloves nails opera',
	'handwear.claws': 'nails claws',
	'harness.cincher': 'corset bodice waist cincher',
	'outer.kimono': 'haori',
	'outer.yukata': 'haori',
	'neck.choker': 'choker collar',
	'legs.ruffle': 'petticoat frills',
	'legs.pleats': 'petticoat',
	'hat.hairband': 'headband alice band',
	'socks.wraps': 'bandage',
	'socks.over': 'thigh high',
};
// Whole outfits people think of by one word: every piece that suits it
const THEMES = {
	bike: 'shoes.biker shoes.combat hat.helmet glasses.goggles hat.gogglesup outer.bomber gloves.fingerless gloves.gloves work.shins work.elbows neck.scarf',
	racing:
		'hat.helmet glasses.goggles outer.track outer.bomber shoes.trainer shoes.hightop gloves.gloves legs.slim work.bib',
	school:
		'top.shirt top.blouse top.polo outer.blazer outer.cardigan neck.tie neck.ribbon legs.pleats legs.straight shoes.loafer shoes.mary socks.knee back.backpack back.satchel',
	uniform:
		'top.shirt outer.blazer outer.military outer.officer legs.pleats legs.straight neck.tie hat.officer shoes.loafer shoes.combat',
	butler:
		'top.shirt outer.waistcoat outer.double outer.vest neck.bow neck.cravat legs.straight legs.slim waistlay.tails gloves.gloves shoes.loafer shoes.brogue glasses.monocle',
	maid: 'apron.maid hat.maid top.dress top.longdress top.blouse shoes.mary socks.knee neck.ribbon',
};
const themed = {};
for (const t in THEMES) for (const k of THEMES[t].split(' ')) themed[k] = (themed[k] || '') + ' ' + t;
const split = t =>
	String(t)
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim()
		.split(' ')
		.filter(Boolean);
const stem = w => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
// Face features: the name shown in results, more words for them, and the page they are on
export const FEAT = {
	shape: ['Face shape', 'head jaw', 'faceshape'],
	eyes: ['Eyes', 'eye shape', 'eyeshape'],
	lashes: ['Lashes', 'eyelashes mascara', 'lashes'],
	brows: ['Brows', 'eyebrows', 'brows'],
	nose: ['Nose', 'nose', 'nose'],
	mouth: ['Mouth', 'lips smile', 'mouth'],
	ears: ['Ears', 'human ears', 'humanears'],
	cheeks: ['Cheeks', 'wrinkles lines', 'faceshape'],
	beard: ['Beard', 'beard facial hair moustache goatee stubble', 'beard'],
};
// Everyday words for things that are listed under another name
const ALSO = {
	motorbike: 'bike',
	motorcycle: 'bike',
	biker: 'bike',
	moped: 'bike',
	racer: 'racing',
	race: 'racing',
	schoolgirl: 'school',
	schoolboy: 'school',
	student: 'school',
	waiter: 'butler',
	servant: 'maid',
	housekeeper: 'maid',
	kitty: 'cat',
	kitten: 'cat',
	pussycat: 'cat',
	puppy: 'dog',
	doggy: 'dog',
	hare: 'rabbit',
	bunny: 'rabbit',
	mustache: 'moustache',
	tache: 'moustache',
	sword: 'sheath',
	katana: 'sheath',
	scabbard: 'sheath',
	specs: 'glasses',
	sunnies: 'shades',
	pants: 'trousers',
	slacks: 'trousers',
	jumper: 'sweater',
	pullover: 'sweater',
	plait: 'braid',
	dreads: 'locs',
	dreadlock: 'locs',
	ponytail: 'pony',
	haori: 'kimono',
	petticoat: 'ruffle',
	corset: 'cincher',
	bangs: 'fringe',
	earphone: 'headphones',
	headset: 'headphones',
	necktie: 'tie',
	purse: 'bag',
	rucksack: 'backpack',
	cyborg: 'machine',
	android: 'robot',
	angel: 'halo',
	demon: 'devil',
	bald: 'shaved',
	winter: 'warm',
	ring: 'hoop',
	gown: 'dress',
	mermaid: 'fin',
};
let index = null;
// Everything that can be picked, as { go: [tab, page, slot], set: [kind, value], label, where, pic }
export function everything() {
	if (index) return index;
	index = [];
	const add = (label, where, words, more) =>
		index.push({
			label,
			where,
			own: split(label).map(stem),
			far: split(where + ' ' + words).map(stem),
			...more,
		});
	for (const [t, tn] of TABS)
		for (const p of pagesOf(t))
			for (const id of p.slots) {
				if (/^(hx|furmark)[23]$/.test(id)) continue;
				const s = SLOTS.find(q => q.id === id);
				const g = s.pics || id;
				for (const k of Object.keys(s.styles).slice(1))
					add(
						s.styles[k][0],
						p.slots.length > 1 && !/^hx/.test(id) ? PART[id] || p.n : p.n,
						[
							tn,
							SLOTWORDS[g] || '',
							ITEMWORDS[g + '.' + k] || '',
							themed[g + '.' + k] || '',
							tagsOf(s, k).join(' '),
						].join(' '),
						{ id: id + '.' + k, slot: id, k, pic: g + '.' + k },
					);
			}
	for (const k in petit.species)
		add(petit.species[k].n, 'Petit animal', 'animal species', {
			id: 'species.' + k,
			set: ['species', k],
			pic: 'species.' + k,
		});
	for (const [k] of FRAMES)
		add(k, 'Figure', 'body figure shape', { id: 'frame.' + k, set: ['frame', k], pic: 'frame-base.' + k });
	for (const k in PERSONA)
		add(PERSONA[k].n, 'Personality', 'personality mood vibe', {
			id: 'persona.' + k,
			set: ['persona', k],
			pic: 'persona.' + k,
		});
	SCENES.forEach(([n], i) =>
		add(n, 'Backdrop', 'backdrop background scene', { id: 'scene.' + i, set: ['scene', i] }),
	);
	// Makeup and skin marks open their page at the right place; the old marks they replace are left out
	const old = new Set(REPLACED instanceof Set ? [...REPLACED] : REPLACED || []);
	for (const q of skinItems || [])
		add(q.label, q.page[0] === 'face' ? 'Makeup' : 'Skin marks', q.words || '', {
			id: 'skin.' + q.label,
			open: q,
		});
	for (const k in MARKS)
		if (!old.has(k))
			add(MARKS[k][0], 'Marking', 'face marking makeup paint', { id: 'mark.' + k, set: ['mark', k] });
	for (const [k, n] of X.pupils)
		if (k !== 'none') add(n, 'Pupils', 'eyes eye pupil', { id: 'pupil.' + k, set: ['pupil', k] });
	for (const k in CUTS)
		add(CUTS[k].n, 'Haircut', 'hair haircut hairstyle ' + cutTags(k).join(' '), {
			id: 'cut.' + k,
			set: ['cut', k],
			pic: 'hairset.' + k,
		});
	for (const g in X.features || {})
		for (const [k, q] of Object.entries(X.features[g]))
			if (k && k !== 'none' && !q.soon)
				add(q.n, FEAT[g]?.[0] || 'Face', 'face ' + (FEAT[g]?.[1] || g), {
					id: 'feat.' + g + '.' + k,
					set: ['feat', g + '.' + k],
					pic: 'feat-' + g + '.' + k,
				});
	return index;
}
const near = (a, b) => {
	if (a[0] !== b[0] || Math.abs(a.length - b.length) > 1 || a.length < 4) return false; // a typo, not another word that happens to contain this one
	let i = 0;
	let j = 0;
	let d = 0;
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) {
			i++;
			j++;
			continue;
		}
		if (++d > 1) return false;
		if (a[i] === b[j + 1] && a[i + 1] === b[j]) {
			i += 2;
			j += 2;
		} else if (a.length > b.length) i++;
		else if (b.length > a.length) j++;
		else {
			i++;
			j++;
		}
	}
	return d + (a.length - i) + (b.length - j) <= 1;
};
// "leather jacket": a fabric plus a garment. Wearing the result also sets the fabric
const cloths = (q, all) => {
	for (const s of SLOTS) {
		const o = s.opts.find(p => p.k === 'mat');
		if (!o) continue;
		const f = o.l.find(([k, t]) =>
			q.some(w => w.length > 3 && (k.startsWith(w) || t.toLowerCase().startsWith(w))),
		);
		if (!f) return [];
		const rest = q.filter(w => !(f[0].startsWith(w) || f[1].toLowerCase().startsWith(w)));
		const ids = SLOTS.filter(z => z.opts.some(p => p.k === 'mat')).map(z => z.id);
		return all
			.filter(
				e =>
					ids.includes(e.slot) &&
					(F => !F?.only?.[f[0]] || F.only[f[0]].includes(e.k))(
						SLOTS.find(z => z.id === e.slot).opts.find(p => p.k === 'mat'),
					) &&
					rest.every(w => e.own.some(v => v.startsWith(w)) || e.far.some(v => v.startsWith(w))),
			)
			.map(e => [
				e.slot !== 'outer'
					? 3
					: /^(bomber|varsity|track|hooded|denim|military|puffer)$/.test(e.k)
						? 0
						: /vest|coat|waistcoat|double|peplum/.test(e.k)
							? 2
							: 1,
				e,
			])
			.sort((a, b) => a[0] - b[0])
			.map(r => r[1])
			.map(e => ({ ...e, id: e.id + '.' + f[0], label: f[1] + ' ' + e.label.toLowerCase(), mat: f[0] }));
	}
	return [];
};
export function search(text) {
	const q = split(text).map(stem);
	if (!q.length) return [];
	const all = everything();
	const soft = cloths(q, all);
	const run = hit =>
		all
			.map(e => {
				let n = 0;
				for (const w of q) {
					const a = e.own.some(v => hit(v, w));
					const b = e.far.some(v => hit(v, w));
					if (!a && !b) return null;
					n += a ? 3 : 1;
					if (e.own.includes(w)) n += 2;
				}
				return [n, e];
			})
			.filter(Boolean)
			.sort((a, b) => b[0] - a[0])
			.map(r => r[1]);
	const l = run((v, w) => v.startsWith(w));
	if (l.length || soft.length) return [...l, ...soft];
	const also = q.map(w => (ALSO[w] ? stem(ALSO[w]) : w));
	const m = also.join() !== q.join() ? run((v, w) => v.startsWith(also[q.indexOf(w)])) : [];
	return m.length ? m : run((v, w) => near(v, w));
}
export const IDEAS = [
	'Wings',
	'Boots',
	'Glasses',
	'Braids',
	'Hood',
	'Skirt',
	'Horns',
	'Robot',
	'Winter',
	'Fantasy',
];
