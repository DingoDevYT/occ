const TABLE = {
	normal: {
		all: {
			legstrap: {
				thigh: {
					top: 'dress longdress widedress pinafore',
					outer: 'kimono yukata lab officer robe coat trench',
					legs: 'pleats ruffle long slit mermaid',
				},
				double: {
					top: 'dress longdress widedress pinafore',
					outer: 'kimono yukata lab officer robe coat trench',
					legs: 'pleats ruffle long slit mermaid',
				},
				pouch: {
					top: 'dress longdress widedress pinafore',
					outer: 'kimono yukata lab officer robe coat trench',
					legs: 'pleats ruffle long slit mermaid',
				},
				holster: {
					top: 'dress longdress widedress pinafore',
					outer: 'kimono yukata lab officer robe coat trench',
					legs: 'pleats long slit mermaid',
				},
				drop: {
					top: 'dress longdress widedress pinafore',
					outer: 'kimono yukata lab officer robe coat trench',
					legs: 'pleats ruffle long slit mermaid',
				},
				shin: { outer: 'kimono yukata robe', legs: 'mermaid' },
				knees: { outer: 'kimono yukata lab officer robe trench', legs: 'long slit mermaid' },
			},
			harness: {
				braces: {
					outer:
						'waistcoat double peplum cardigan kimono yukata lab officer bomber varsity track hooded denim puffer blazer military vest puffvest robe coat trench',
				},
				ribbon: { cape: 'cloak' },
			},
			sleeves: {
				plain: {
					outer: 'cardigan lab officer bomber varsity track hooded denim puffer blazer military coat trench',
				},
				bell: {
					outer: 'cardigan lab officer bomber varsity track hooded denim puffer blazer military coat trench',
				},
				puff: {
					outer: 'cardigan lab officer bomber varsity track hooded denim puffer blazer military coat trench',
				},
				kimono: {
					outer: 'cardigan lab officer bomber varsity track hooded denim puffer blazer military coat trench',
				},
			},
			bracers: { shins: { outer: 'kimono' }, arms: { sleeves: 'puff' } },
			work: { shins: { outer: 'kimono' } },
			shinplate: {
				knight: { outer: 'kimono' },
				laced: { outer: 'kimono' },
				scout: { outer: 'kimono' },
				shell: { outer: 'kimono' },
				bone: { outer: 'kimono yukata' },
			},
			top: { ziphoodie: { outer: 'hooded' } },
			necklace: {
				chunky: { neck: 'shawl', cape: 'hooded hoodup' },
				thin: { cape: 'capelet hooded hoodup' },
				double: { cape: 'capelet hooded hoodup' },
				bell: { cape: 'capelet hooded hoodup' },
				spikes: { cape: 'capelet hooded hoodup' },
				bandana: { cape: 'capelet hooded hoodup' },
				bolo: { cape: 'capelet hooded hoodup' },
				medal: { cape: 'capelet hooded hoodup' },
				goggles: { cape: 'hooded hoodup' },
			},
			shoulders: {
				two: { cape: 'cloak capelet hooded hoodup open' },
				three: { cape: 'cloak capelet hooded hoodup open' },
				one: { cape: 'cloak capelet hooded hoodup open' },
			},
			neck: {
				bow: { cape: 'capelet hooded hoodup' },
				ribbon: { cape: 'capelet hooded hoodup' },
				choker: { cape: 'capelet hooded hoodup' },
				cravat: { cape: 'hooded hoodup' },
			},
			tech: { core: { cape: 'capelet hooded hoodup' }, lights: { cape: 'capelet hooded hoodup' } },
			armplate: {
				knight: { sleeves: 'puff' },
				laced: { sleeves: 'puff' },
				scout: { sleeves: 'puff' },
				shell: { sleeves: 'puff' },
				bone: { sleeves: 'puff' },
			},
			mechleg: { plate: { socks: 'tights' }, slim: { socks: 'tights' }, heavy: { socks: 'tights' } },
			legwear: { torn: { socks: 'tights' } },
			tailbelt: { belt: { tail: 'puff' }, studs: { tail: 'puff' }, cuff: { tail: 'puff' } },
			beak: {
				hawk: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
					mask: 'gaiter',
				},
				owl: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
				},
				crow: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
					mask: 'gaiter',
				},
				songbird: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
					mask: 'gaiter',
				},
				parrot: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
				},
				duck: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
					mask: 'gaiter',
				},
				goose: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
				},
				penguin: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
				},
				toucan: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
				},
				pelican: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
				},
				flamingo: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
				},
				chicken: {
					headform: 'wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
					mask: 'gaiter',
				},
			},
			folk: { rope: { apron: 'waist bib maid' } },
			gloves: {
				gloves: { handwear: 'long' },
				fingerless: { handwear: 'long' },
				long: { handwear: 'long' },
				wraps: { handwear: 'long' },
			},
			ears: {
				cat: { hat: 'tophat chef' },
				wolf: { hat: 'tophat chef' },
				raccoon: { hat: 'tophat chef' },
				bear: { hat: 'tophat chef' },
				lynx: { hat: 'tophat chef' },
				hyena: { hat: 'chef' },
				horse: { hat: 'chef' },
				folded: { hat: 'chef' },
			},
			horns: { small: { hat: 'tophat chef' }, halo: { hat: 'tophat chef' }, swept: { hat: 'chef' } },
		},
		part: {
			back: {
				backhair: 'straight wavy verylong boxbraids hime',
				tail: 'ninetails',
				hair: 'long',
				backpiece: 'jet guitar',
			},
			backpiece: { backhair: 'straight wavy verylong boxbraids hime', tail: 'ninetails', hair: 'long' },
			ears: {
				hat: 'cone officer tophat minitop sleepcap chef',
				wholehead: 'ball egg box can pill prism hex gem heart',
				headform: 'critter lizard',
				hair: 'pixie side',
				fringe:
					'choppy feathered sweptl sweptr blunt micro arch part sidepart loose wave curtain mshape eyel eyer centre wispy spiky back pomp quiff slickside wet diagonal airy wind curly coily twists',
				backhair:
					'tapered spiky bob inverted wolf layered straight wavy verylong mane undercut crest up low split afro afrobig curltop coils curlybob bigcurls locsshort beastmane plume crestfeathers leafy tentacles drift blaze pixel pixellong shaggy round hime jelly mullet mohawk asym messy windswept wet crownbraid',
				horns: 'swept',
				hx1: 'ponyhigh ponylow sidetail twinhigh twinlow drills braid braids bun buns topknot messybun buntails puff puffs fishtail sidebraid ribbonloops ribbontail curltail curltwins loctail braidtail loops tufts',
				hx2: 'ponyhigh ponylow sidetail twinhigh twinlow drills braid braids bun buns topknot messybun buntails puff puffs fishtail sidebraid ribbonloops ribbontail curltail curltwins loctail braidtail loops tufts',
				hx3: 'ponyhigh ponylow sidetail twinhigh twinlow drills braid braids bun buns topknot messybun buntails puff puffs fishtail sidebraid ribbonloops ribbontail curltail curltwins loctail braidtail loops tufts',
			},
			sleeves: {
				outer:
					'cardigan kimono yukata lab officer bomber varsity track hooded denim puffer blazer military robe coat trench',
				handwear: 'long',
				top: 'tee blouse polo croptee dress widedress',
				folk: 'wraps',
				work: 'elbows',
				armplate: 'bone',
				bracers: 'arms both',
				legstrap: 'bandage',
			},
			mecharm: {
				top: 'tee shirt tunic hoodie ziphoodie longsleeve sweater turtle croptee longdress',
				outer:
					'cardigan kimono yukata lab officer bomber varsity track hooded denim puffer blazer military robe coat trench',
				sleeves: 'plain bell puff kimono',
				handwear: 'long',
				gloves: 'long wraps',
				wings: 'feather',
				folk: 'wraps',
				work: 'elbows',
			},
			gloves: {
				handwear: 'knuckle half long claws',
				sleeves: 'plain bell puff kimono',
				folk: 'wraps furwrist rufwrist',
				top: 'shirt tunic hoodie ziphoodie longsleeve sweater turtle longdress',
				outer: 'kimono lab officer hooded blazer military coat trench',
				shoes: 'heeltall pump stomp',
			},
			necklace: {
				cape: 'cloak long short torn half capelet hooded hoodup open one',
				neck: 'loose cravat scarf cowl fur shawl',
				outer:
					'waistcoat double peplum cardigan kimono yukata lab officer bomber varsity track hooded denim puffer blazer military vest puffvest robe coat trench',
				folk: 'feather leaf',
				top: 'shirt blouse polo hoodie ziphoodie',
				back: 'hiking',
				chestplate: 'scout shell',
			},
			shoulders: {
				cape: 'cloak long short torn half capelet hooded hoodup open one',
				harness: 'cape',
				top: 'blouse',
				neck: 'shawl',
			},
			legs: {
				outer: 'kimono yukata lab officer robe coat trench',
				cape: 'cloak',
				top: 'tunic dress longdress widedress pinafore',
				shoes: 'thighs',
				waistlay: 'tied half',
				folk: 'tabard',
				socks: 'warmers',
			},
			legstrap: {
				top: 'tunic dress longdress widedress pinafore',
				outer: 'kimono yukata lab officer robe coat trench',
				legs: 'pleats ruffle long slit mermaid',
				waistlay: 'tied half',
				cape: 'cloak long torn',
				folk: 'tabard',
				apron: 'waist bib',
			},
			mechleg: {
				legs: 'straight slim baggy jogger cargo flare pyjama capri shorts swim harem hakama dungarees long slit mermaid',
				socks: 'tights warmers wraps',
				outer: 'kimono yukata lab officer robe coat trench',
				legwear: 'stockings twotone torn net warmers',
				shoes: 'tall heeltall thighs armour cuffed',
				cape: 'cloak',
				top: 'dress longdress widedress pinafore',
				bracers: 'shins both',
				shinplate: 'bone',
			},
			legwear: {
				socks: 'tights warmers',
				legs: 'straight slim baggy jogger cargo flare pyjama capri shorts harem hakama dungarees long slit mermaid',
				shoes:
					'boot combat tall rain heeltall split biker thighs stomp cowboy skate armour robot bandaged cuffed',
				outer: 'kimono yukata lab officer robe coat trench',
				cape: 'cloak',
				bracers: 'shins both',
				top: 'dress longdress pinafore',
			},
			top: {
				outer:
					'waistcoat double peplum cardigan kimono yukata lab officer bomber varsity track hooded denim puffer blazer military vest puffvest robe coat trench',
				cape: 'cloak long short torn half capelet hooded hoodup open one',
				folk: 'tabard',
				legs: 'dungarees',
				work: 'vest',
				chestplate: 'knight laced scout',
				apron: 'bib maid',
				armour: 'plate leather',
				harness: 'cape',
				back: 'hiking',
			},
			harness: {
				outer:
					'waistcoat double peplum cardigan kimono yukata lab officer bomber varsity track hooded denim puffer blazer military vest puffvest robe coat trench',
				cape: 'cloak long short torn half capelet hooded hoodup open one',
				work: 'vest back bib',
				chestplate: 'knight laced scout shell bone',
				folk: 'tabard',
				armour: 'plate leather harness',
				apron: 'bib maid',
				back: 'backpack mini hiking',
				backhair: 'straight wavy verylong boxbraids hime',
				tech: 'antenna',
				backpiece: 'jet guitar tank',
				neck: 'scarf shawl',
				tail: 'ninetails',
			},
			apron: {
				outer:
					'waistcoat double peplum cardigan kimono yukata lab officer bomber varsity track hooded puffer blazer military vest puffvest robe coat trench',
				waistlay: 'tied half tails drape sash bow',
				cape: 'cloak',
				waistplate: 'knight laced shell bone',
			},
			bracers: {
				sleeves: 'plain bell puff kimono',
				outer:
					'cardigan kimono yukata lab officer bomber varsity track hooded denim puffer blazer military robe coat trench',
				folk: 'wraps furwrist',
				armplate: 'knight laced scout shell bone',
				legstrap: 'cuffs spikes bandage',
				mecharm: 'plate heavy',
				gloves: 'wraps',
			},
			work: { outer: 'kimono yukata officer robe trench', legs: 'long slit mermaid', cape: 'cloak' },
			shinplate: {
				outer: 'kimono yukata lab officer robe trench',
				legs: 'long slit mermaid',
				work: 'shins',
				cape: 'cloak',
			},
			neck: {
				cape: 'cloak capelet hooded hoodup open one',
				harness: 'cross rig cape',
				chestplate: 'knight laced scout shell bone',
				work: 'bib',
				armour: 'plate leather harness',
				folk: 'tabard feather leaf',
				necklace: 'bandana',
				tech: 'core',
				apron: 'bib maid',
				outer: 'hooded puffer puffvest trench',
			},
			shoes: {
				legwear: 'warmers spats',
				socks: 'warmers',
				legs: 'straight baggy cargo flare pyjama dungarees',
			},
			glasses: { hat: 'helmet', fringe: 'eyel eyer' },
			hair: {
				cape: 'hoodup',
				hat: 'cap beanie beret witch straw cone officer bucket tophat hardhat helmet headscarf sleepcap chef',
				backhair:
					'tapered spiky bob inverted wolf layered straight wavy verylong mane up low split afro afrobig curltop coils curlybob bigcurls locs locsshort boxbraids twists beastmane plume leafy tentacles drift blaze pixel pixellong shaggy round hime jelly mullet asym messy windswept crownbraid',
				wholehead: 'ball box can pill prism hex gem',
				crest: 'woolcap',
				mane: 'lionmane',
				clips: 'veil',
				headform: 'critter',
			},
			outer: {
				cape: 'cloak long short torn half capelet hooded hoodup open one',
				work: 'vest back bib',
				folk: 'tabard',
				chestplate: 'knight laced scout shell bone',
				armour: 'plate leather',
				back: 'backpack hiking',
				harness: 'cape',
				tail: 'ninetails',
				backhair: 'verylong hime',
			},
			armour: {
				work: 'vest back bib',
				chestplate: 'knight laced scout shell bone',
				cape: 'cloak long short torn half capelet hooded hoodup open one',
				folk: 'tabard',
				back: 'backpack hiking',
				apron: 'bib maid',
				backhair: 'verylong hime',
				tail: 'ninetails',
			},
			chestplate: {
				work: 'vest bib',
				folk: 'tabard',
				cape: 'cloak capelet hooded hoodup open one',
				apron: 'bib maid',
				neck: 'scarf',
			},
			shoulderplate: {
				cape: 'cloak capelet hooded hoodup open one',
				shoulders: 'two three one',
				harness: 'cape',
				neck: 'shawl',
			},
			belt: {
				harness: 'cincher cape',
				armour: 'plate leather',
				chestplate: 'knight laced scout shell bone',
				work: 'vest bib',
				cape: 'cloak one',
				folk: 'tabard',
				apron: 'bib maid',
				tail: 'ninetails',
			},
			overskirt: { cape: 'cloak', overskirt2: 'chains' },
			overskirt2: { cape: 'cloak' },
			waistplate: { cape: 'cloak' },
			waistlay: { cape: 'cloak long torn half', waistplate: 'knight laced shell bone' },
			tech: { cape: 'cloak capelet hooded hoodup open one', folk: 'tabard' },
			folk: {
				apron: 'waist bib maid',
				waistlay: 'tied half tails drape sash belts',
				cape: 'cloak one',
				waistplate: 'knight laced shell bone',
			},
			hat: { cape: 'hoodup', clips: 'veil' },
			armplate: { sleeves: 'plain bell puff kimono', folk: 'wraps', mecharm: 'heavy' },
			tailbelt: {
				tail: 'cat lion dragon devil puff shark dipped rat horse bob tiger beaver scorpion snake bird twotails ninetails own',
			},
			floating: { tail: 'squirrel scorpion ninetails' },
			wings: { tail: 'ninetails' },
			tail: { extras: 'tentacles' },
			beak: {
				headform:
					'critter wolf bear cat bigcat fox dog panda bull goat rabbit duck crow eagle lizard dragon shark',
				mask: 'mask gaiter gasmask respirator',
				wholehead: 'ball egg box can pill cone pyramid prism hex drop',
				jowls: 'jowls',
				chinfur: 'beard',
			},
			mask: {
				beak: 'hawk owl crow songbird parrot duck goose penguin chicken',
				muzzle: 'trunk',
				wholehead: 'gem',
			},
			horns: { hat: 'cone officer tophat chef', wholehead: 'egg box can pill prism hex gem heart' },
		},
	},
}; // by build: normal, petit. A build without a table: nothing is said there
const has = (list, st) => !!list && (list === '*' || (' ' + list + ' ').includes(' ' + st + ' '));
export function makeCovered(stage, S, K) {
	let off = [];
	let turn = 0;
	let slot = null;
	let T = null;
	const el = document.createElement('div');
	const text = document.createElement('span');
	const b = document.createElement('button');
	el.id = 'under';
	el.hidden = true;
	el.setAttribute('role', 'status');
	b.className = 'hot';
	el.append(text, b);
	stage.append(el);
	const sheer = id => S.cfg[id]?.o?.mat === 'sheer' && /^(cape|legs|top|outer)$/.test(id);
	const /* nothing is hidden under what one sees through */ worn = id =>
			S.cfg[id]?.s && S.cfg[id].s !== 'none' && !S.hidden.has(id);
	const built = id =>
		K.hero()?.meshes.some(m => m.userData.key === id && m.visible && m.geometry.drawRange.count !== 0);

	const covers = id => {
		const one = Object.keys(T.all[id]?.[S.cfg[id].s] || {}).filter(
			c => worn(c) && !sheer(c) && has(T.all[id][S.cfg[id].s][c], S.cfg[c].s),
		);
		if (one.length) return one;
		return built(id)
			? []
			: Object.keys(T.part[id] || {}).filter(c => worn(c) && !sheer(c) && has(T.part[id][c], S.cfg[c].s));
	};
	const names = l =>
		l
			.slice(0, 2)
			.map(id => K.nameOf(id, S.cfg[id].s))
			.join(', ') + (l.length > 2 ? ' +' + (l.length - 2) : '');
	const back = () => {
		const n = off.length;
		for (const i of off) S.hidden.delete(i);
		off = [];
		return n;
	};
	const say = l => {
		text.textContent = (off.length ? 'Taken off for a look: ' : 'Hidden under: ') + names(l);
		b.textContent = off.length ? 'Put back' : 'Show';
	};
	b.onclick = e => {
		e.stopPropagation();
		if (back()) {
			K.redraw();
			say(el._l);
			return;
		}
		off = el._l.filter(i => !S.hidden.has(i));
		for (const i of off) S.hidden.add(i);
		say(el._l);
		K.redraw();
	};
	const open = on => {
		el.hidden = !on;
		K.lift(on ? el.offsetHeight + 8 : 0);
	};
	return {
		el,
		get on() {
			return !el.hidden;
		},
		leave() {
			turn++;
			slot = null;
			open(false);
			if (back()) K.redraw();
		},
		async look(id) {
			const t = ++turn;
			open(false);
			slot = id;
			if (back()) K.redraw();
			T = TABLE[S.cfg.kind === 'petit' ? 'petit' : 'normal'];
			if (!T || S.cfg[id].s === 'none' || S.hidden.has(id)) return;
			await K.settled();
			if (t !== turn) return;
			const l = covers(id);
			if (!l.length) return;
			el._l = l;
			say(l);
			open(true);
		},
		// after every build: gone as soon as the piece can be seen
		check() {
			if (
				!el.hidden &&
				!off.length &&
				slot &&
				(!(T = TABLE[S.cfg.kind === 'petit' ? 'petit' : 'normal']) ||
					S.cfg[slot].s === 'none' ||
					!covers(slot).length)
			)
				this.leave();
		},
	};
}
