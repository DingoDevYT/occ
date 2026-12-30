// Small pictures the page draws itself: body presets, how clothes fit, and plain face parts
const N = 144;
const INK = '#aab0c6';
const HOT = '#d9ff3a';
const BACK = '#3a3f52';
const board = f => {
	const c = document.createElement('canvas');
	c.width = c.height = N;
	c.className = 'pic';
	const g = c.getContext('2d');
	g.fillStyle = BACK;
	g.fillRect(0, 0, N, N);
	g.lineJoin = g.lineCap = 'round';
	f(g);
	return c;
};
const poly = (g, p, fill) => {
	g.beginPath();
	p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
	g.closePath();
	g.fillStyle = fill;
	g.fill();
};
const twin = (g, f) => {
	for (const s of [-1, 1]) {
		g.save();
		g.translate(72, 0);
		g.scale(s, 1);
		f(g, s);
		g.restore();
	}
};
const limb = (g, a, b, w0, w1, fill) => {
	const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
	const x = -(b[1] - a[1]) / d;
	const y = (b[0] - a[0]) / d;
	poly(
		g,
		[
			[a[0] + x * w0, a[1] + y * w0],
			[b[0] + x * w1, b[1] + y * w1],
			[b[0] - x * w1, b[1] - y * w1],
			[a[0] - x * w0, a[1] - y * w0],
		],
		fill,
	);
	for (const [p, w] of [
		[a, w0],
		[b, w1],
	]) {
		g.beginPath();
		g.arc(p[0], p[1], Math.abs(w), 0, 7);
		g.fill();
	}
};

export const BODYROWS = [
	[
		'Shoulders',
		'shoulders',
		[
			['Narrow', { shoulders: -0.7 }],
			['Normal', { shoulders: 0 }],
			['Wide', { shoulders: 0.5 }],
			['Very wide', { shoulders: 1 }],
		],
	],
	[
		'Chest',
		'chest',
		[
			['Flat', { chest: -0.8 }],
			['Normal', { chest: 0 }],
			['Full', { chest: 0.5 }],
			['Very full', { chest: 1 }],
		],
	],
	[
		'Waist',
		'waist',
		[
			['Thin', { waist: -0.7, belly: 0 }],
			['Normal', { waist: 0, belly: 0 }],
			['Straight', { waist: 0.5, belly: 0 }],
			['Round', { waist: 0.6, belly: 0.8 }],
		],
	],
	[
		'Legs',
		'legs',
		[
			['Short', { legs: -0.7, thighs: 0, calves: 0 }],
			['Normal', { legs: 0, thighs: 0, calves: 0 }],
			['Long', { legs: 0.7, thighs: 0, calves: 0 }],
			['Strong', { legs: 0, thighs: 0.8, calves: 0.7 }],
		],
	],
	[
		'Arms',
		'arms',
		[
			['Thin', { biceps: -0.6, forearms: -0.5 }],
			['Normal', { biceps: 0, forearms: 0 }],
			['Strong', { biceps: 0.6, forearms: 0.4 }],
			['Very strong', { biceps: 1, forearms: 1 }],
		],
	],
	[
		'Hands',
		'hands',
		[
			['Small', { hands: -0.7 }],
			['Normal', { hands: 0 }],
			['Big', { hands: 0.8 }],
		],
	],
];
export const bodyPic = (shape, part) =>
	board(g => {
		const v = k => shape[k] || 0;
		const on = p => (p === part ? HOT : INK);
		const legs = 46 * (1 + v('legs') * 0.34);
		const hip = 78 - v('legs') * 4;
		const sh = 17 * (1 + v('shoulders') * 0.42);
		const wa = 11 * (1 + v('waist') * 0.45);
		const ch = 14 * (1 + v('chest') * 0.3);
		const top = hip - 38;
		if (part === 'hands') {
			const s = 1 + v('hands') * 0.45;
			g.save();
			g.translate(72, 96);
			g.scale(s, s);
			for (let i = 0; i < 4; i++)
				limb(g, [-15 + i * 10, -8], [-18 + i * 12, -40 - (i === 1 || i === 2 ? 8 : 0)], 5, 4.5, HOT);
			limb(g, [16, 6], [32, -12], 5.5, 4.5, HOT);
			g.beginPath();
			g.roundRect(-20, -12, 40, 34, 12);
			g.fill();
			limb(g, [0, 24], [0, 60], 11, 11, INK);
			g.restore();
			return;
		}
		g.save();
		g.translate(0, 6);
		twin(g, q => {
			limb(q, [7, hip], [9, hip + legs * 0.5], 7.5 * (1 + v('thighs') * 0.4), 5.5, on('legs'));
			limb(q, [9, hip + legs * 0.5], [9, hip + legs], 5.6 * (1 + v('calves') * 0.4), 4, on('legs'));
			limb(
				q,
				[sh, top + 4],
				[sh + 5, top + 22],
				4.6 * (1 + v('biceps') * 0.7),
				4 * (1 + v('biceps') * 0.3),
				on('arms'),
			);
			limb(q, [sh + 5, top + 22], [sh + 7, top + 40], 4 * (1 + v('forearms') * 0.5), 3, on('arms'));
		});
		poly(
			g,
			[
				[72 - ch, top + 8],
				[72 + ch, top + 8],
				[72 + wa, top + 24],
				[72 + 13, hip + 4],
				[72 - 13, hip + 4],
				[72 - wa, top + 24],
			],
			INK,
		);
		if (part === 'waist') {
			poly(
				g,
				[
					[72 - (ch + wa) / 2, top + 16],
					[72 + (ch + wa) / 2, top + 16],
					[72 + wa, top + 24],
					[72 + (wa + 13) / 2, hip - 6],
					[72 - (wa + 13) / 2, hip - 6],
					[72 - wa, top + 24],
				],
				HOT,
			);
			if (v('belly') > 0) {
				g.beginPath();
				g.ellipse(72, top + 25, wa + v('belly') * 4, 10, 0, 0, 7);
				g.fillStyle = HOT;
				g.fill();
			}
		}
		limb(g, [72 - sh, top + 4], [72 + sh, top + 4], 5, 5, on('shoulders'));
		if (part === 'chest') {
			g.beginPath();
			g.roundRect(72 - ch - 1, top + 4, ch * 2 + 2, 12 + v('chest') * 3, 5);
			g.fillStyle = HOT;
			g.fill();
		}
		g.fillStyle = INK;
		g.fillRect(68, top - 8, 8, 10);
		g.beginPath();
		g.ellipse(72, top - 18, 11, 13, 0, 0, 7);
		g.fill();
		g.restore();
	});

const STEPS = {
	len: [
		['Short', -0.7],
		['Normal', 0],
		['Long', 0.7],
	],
	slv: [
		['Short', -0.7],
		['Normal', 0],
		['Long', 0.7],
	],
	size: [
		['Small', -0.7],
		['Normal', 0],
		['Big', 0.7],
	],
	bag: [
		['Slim', -0.7],
		['Normal', 0],
		['Wide', 0.7],
	],
	sole: [
		['Flat', -0.6],
		['Normal', 0],
		['Platform', 0.8],
	],
	heel: [
		['Low', -0.6],
		['Normal', 0],
		['High', 0.7],
	],
	open: [
		['Closed', 0],
		['A little', 0.4],
		['Open', 0.9],
	],
	flare: [
		['Straight', 0],
		['Some', 0.5],
		['Wide', 1],
	],
	rise: [
		['Low', -0.7],
		['Normal', 0],
		['High', 0.7],
	],
	vol: [
		['Flat', -0.6],
		['Normal', 0],
		['Full', 0.7],
	],
	curl: [
		['Straight', 0],
		['Wavy', 0.45],
		['Curly', 0.9],
	],
	droop: [
		['Up', -0.6],
		['Normal', 0],
		['Down', 0.8],
	],
	fat: [
		['Thin', -0.6],
		['Normal', 0],
		['Thick', 0.7],
	],
};
export const stepsOf = (o, slot) => {
	const l = STEPS[o.k];
	if (!l || o.t !== 'rng') return null;
	const lo = o.lo ?? -1;
	const q = l.filter(p => p[1] >= lo - 0.001);
	return q.length < 2
		? null
		: o.k === 'size' && /^(top|outer|sleeves)$/.test(slot)
			? q.map(([t, v]) => [{ Small: 'Tight', Big: 'Loose' }[t] || t, v])
			: q;
};
export const fitPic = (slot, key, val, o = {}) =>
	board(g => {
		const q = { len: 0, slv: 0, size: 0, bag: 0, ...o, [key]: val };
		if (slot === 'legs' && !o.skirt) {
			const L = 82 * (1 + q.len * 0.32);
			const w = 10 * (1 + q.bag * 0.55);
			const up = 28 - (q.rise || 0) * 8;
			twin(g, c => limb(c, [11, up + 14], [15, up + L], w + 3, w, /^(len|bag)$/.test(key) ? HOT : INK));
			g.fillStyle = key === 'rise' ? HOT : INK;
			g.fillRect(46, up, 52, 18);
			return;
		}
		if (slot === 'legs') {
			const L = 70 * (1 + q.len * 0.5);
			const w = 34 + q.size * 14;
			poly(
				g,
				[
					[50, 30],
					[94, 30],
					[72 + w, 30 + L],
					[72 - w, 30 + L],
				],
				HOT,
			);
			g.fillStyle = INK;
			g.fillRect(48, 24, 48, 10);
			return;
		}
		if (slot === 'shoes') {
			const up = 62 - (key === 'len' ? val * 34 : 0);
			const s = 7 + (key === 'sole' ? val * 10 : 0);
			const h = key === 'heel' ? 14 + val * 14 : 0;
			poly(
				g,
				[
					[44, up],
					[74, up],
					[78, 78],
					[112, 88],
					[114, 104],
					[42, 104 - h],
				],
				key === 'len' ? HOT : INK,
			);
			poly(
				g,
				h
					? [
							[42, 104 - h],
							[58, 106 - h],
							[54, 112],
							[44, 112],
						]
					: [
							[40, 104],
							[116, 104],
							[116, 104 + s],
							[40, 104 + s],
						],
				key === 'len' ? INK : HOT,
			);
			return;
		}
		if (/^(top|outer|sleeves)$/.test(slot)) {
			const w = 25 * (1 + q.size * 0.28);
			const L = 62 * (1 + q.len * 0.42);
			const s = 48 * (1 + q.slv * 0.62);
			const arm = key === 'slv' || slot === 'sleeves';
			const fl = (q.flare || 0) * 16;
			twin(g, c =>
				limb(c, [w - 3, 40], [w + 5 + s * 0.32, 40 + s], 9 + q.size * 3, 7 + q.size * 2, arm ? HOT : INK),
			);
			poly(
				g,
				[
					[72 - w, 30],
					[60, 25],
					[84, 25],
					[72 + w, 30],
					[70 + w + fl, 30 + L],
					[74 - w - fl, 30 + L],
				],
				arm ? INK : HOT,
			);
			if (slot === 'outer') {
				const gap = 3 + (key === 'open' ? val * 22 : 5);
				poly(
					g,
					[
						[72 - gap * 0.5, 25],
						[72 + gap * 0.5, 25],
						[72 + gap, 31 + L],
						[72 - gap, 31 + L],
					],
					BACK,
				);
			}
			return;
		}
		const t = (val + 1) / 2;
		if (key === 'curl') {
			g.strokeStyle = HOT;
			g.lineWidth = 9;
			for (const x of [48, 72, 96]) {
				g.beginPath();
				for (let y = 26; y <= 118; y += 3)
					g[y === 26 ? 'moveTo' : 'lineTo'](x + Math.sin((y - 26) / 13) * val * 11, y);
				g.stroke();
			}
			return;
		}
		if (/^(fat|size|vol)$/.test(key)) {
			g.beginPath();
			g.arc(72, 72, 14 + t * 34, 0, 7);
			g.fillStyle = HOT;
			g.fill();
			return;
		}
		g.strokeStyle = '#5b6278';
		g.lineWidth = 14;
		g.beginPath();
		g.moveTo(28, 72);
		g.lineTo(116, 72);
		g.stroke();
		g.strokeStyle = HOT;
		g.beginPath();
		g.moveTo(28, 72);
		g.lineTo(28 + 18 + t * 70, 72);
		g.stroke();
	});

// plain face parts, until close-up pictures exist
export const facePic = (part, k, skin = '#fbdcc6') =>
	board(g => {
		g.fillStyle = skin;
		g.fillRect(0, 0, N, N);
		g.strokeStyle = g.fillStyle = '#5a3034';
		g.lineWidth = 6;
		if (part === 'mouth') {
			g.beginPath();
			g.moveTo(42, 66);
			g.quadraticCurveTo(72, k === 'none' ? 88 : 80, 102, 66);
			if (k !== 'none') {
				g.quadraticCurveTo(72, 112, 42, 66);
				g.fill();
				const tooth = (x, y, d, w = 6) =>
					poly(
						g,
						[
							[x - w, y],
							[x + w, y],
							[x, y + d],
						],
						'#ffffff',
					);
				if (k === 'up' || k === 'both') {
					tooth(56, 73, 13);
					tooth(88, 73, 13);
				}
				if (k === 'low' || k === 'both') {
					tooth(62, 91, -11);
					tooth(82, 91, -11);
				}
				if (k === 'sharp') for (let x = 52; x < 96; x += 10) tooth(x, 74, 11, 5);
			} else g.stroke();
		}
		if (part === 'nose') {
			g.beginPath();
			g.moveTo(74, 54);
			g.quadraticCurveTo(82, 78, 86, 84);
			g.quadraticCurveTo(78, 92, 66, 88);
			g.stroke();
		}
		if (part === 'ears') {
			g.beginPath();
			g.moveTo(58, 44);
			g.bezierCurveTo(98, 20, 110, 66, 88, 88);
			g.bezierCurveTo(80, 100, 74, 112, 60, 104);
			g.stroke();
			g.beginPath();
			g.moveTo(70, 54);
			g.quadraticCurveTo(92, 52, 78, 80);
			g.stroke();
		}
		if (part === 'brows') {
			g.lineWidth = 11;
			g.beginPath();
			g.moveTo(34, 82);
			g.quadraticCurveTo(70, 52, 112, 72);
			g.stroke();
		}
		if (part === 'lashes') {
			g.lineWidth = 9;
			g.beginPath();
			g.moveTo(32, 84);
			g.quadraticCurveTo(72, 48, 112, 80);
			g.stroke();
			g.lineWidth = 5;
			for (const [x, y, a, b] of [
				[104, 74, 118, 60],
				[92, 66, 104, 50],
				[78, 62, 84, 46],
			]) {
				g.beginPath();
				g.moveTo(x, y);
				g.lineTo(a, b);
				g.stroke();
			}
		}
	});

// Plain outlines of face shapes: [width, height, jaw width, chin point]
const HEAD = {
	'': [1, 1, 0.62, 0.5],
	round: [1.1, 0.94, 0.8, 0.15],
	oval: [0.94, 1.06, 0.62, 0.3],
	heart: [1.08, 1, 0.44, 0.9],
	square: [1.04, 0.98, 0.94, 0.1],
	long: [0.88, 1.18, 0.66, 0.35],
	diamond: [0.98, 1.06, 0.42, 0.8],
	soft: [1.04, 0.98, 0.72, 0.1],
	sharp: [0.94, 1.06, 0.46, 1],
	widejaw: [1, 1, 1.02, 0.15],
	point: [0.98, 1.08, 0.4, 1],
	baby: [1.14, 0.88, 0.84, 0.05],
	chisel: [1, 1.04, 0.88, 0.45],
	slim: [0.84, 1.08, 0.52, 0.6],
	heavy: [1.12, 1.02, 1.06, 0.1],
};
export const headPic = (k, skin) =>
	board(g => {
		const [w, h, j, p] = HEAD[k] || HEAD[''];
		const X = 42 * w;
		const top = 72 - 50 * h;
		const low = 72 + 48 * h;
		const J = 42 * j;
		g.fillStyle = skin;
		g.strokeStyle = '#5a3034';
		g.lineWidth = 5;
		g.beginPath();
		g.moveTo(72 - X, 62);
		g.bezierCurveTo(72 - X, top - 8, 72 + X, top - 8, 72 + X, 62);
		g.bezierCurveTo(72 + X, 92, 72 + J, low - 14, 72 + 14 - p * 9, low);
		g.quadraticCurveTo(72, low + 5, 72 - 14 + p * 9, low);
		g.bezierCurveTo(72 - J, low - 14, 72 - X, 92, 72 - X, 62);
		g.fill();
		g.stroke();
		g.fillStyle = '#5a3034';
		for (const s of [-1, 1]) {
			g.beginPath();
			g.ellipse(72 + s * 18 * w, 70, 5, 7, 0, 0, 7);
			g.fill();
		}
	});
export const beardPic = skin =>
	board(g => {
		g.fillStyle = skin;
		g.fillRect(0, 0, N, N);
		g.fillStyle = '#5a3034';
		g.beginPath();
		g.moveTo(22, 40);
		g.quadraticCurveTo(38, 74, 72, 72);
		g.quadraticCurveTo(106, 74, 122, 40);
		g.quadraticCurveTo(120, 118, 72, 128);
		g.quadraticCurveTo(24, 118, 22, 40);
		g.fill();
		g.fillStyle = skin;
		g.beginPath();
		g.ellipse(72, 88, 17, 6, 0, 0, 7);
		g.fill();
	});
// A plain drawing of an icon on the usual picture background
export const iconPic = path =>
	board(g => {
		if (!path) return;
		g.translate(36, 36);
		g.scale(72 / 256, 72 / 256);
		g.fillStyle = '#7d849c';
		g.fill(new Path2D(path));
	});
