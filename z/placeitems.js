// The items for placing by hand
import * as THREE from 'three';
import { Builder, FORM } from '../js/geo.js';
const { sin, cos, abs, min, max, hypot, atan2, PI } = Math;
const TAU = PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
// The paint of a piece: which colour it takes, and its finish
const G = (dye, finish = 0) => [finish / 8 + 0.001, dye / 8 + 0.001, 0];
const SHINY = 4;
const METAL = 5;
const GLOW = 6;
const PICTURE = 7;

// drawing tools
const area = P => {
	let a = 0;
	for (let i = 0; i < P.length; i++) {
		const [x, y] = P[i];
		const [u, v] = P[(i + 1) % P.length];
		a += x * v - u * y;
	}
	return a;
};
const ccw = P => (area(P) < 0 ? [...P].reverse() : P);
// Rounds every corner of an outline. k: how much, 0 to .5, or one value per corner
const soft = (P, k = 0.3, n = 4) =>
	P.flatMap((b, i) => {
		const a = P[(i + P.length - 1) % P.length];
		const c = P[(i + 1) % P.length];
		const q = Array.isArray(k) ? k[i % k.length] : k;
		if (q < 0.01) return [b];
		const s = [mix(b[0], a[0], q), mix(b[1], a[1], q)];
		const e = [mix(b[0], c[0], q), mix(b[1], c[1], q)];
		return Array.from({ length: n + 1 }, (_, j) => {
			const t = j / n;
			const u = 1 - t;
			return [u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]];
		});
	});
const roundP = (r, n = 28, ry = r) =>
	Array.from({ length: n }, (_, i) => [cos((i / n) * TAU) * r, sin((i / n) * TAU) * ry]);
const starry = (n, R, r, a = PI / 2) =>
	Array.from({ length: n * 2 }, (_, i) => {
		const t = a + (i / (n * 2)) * TAU;
		const q = i % 2 ? r : R;
		return [cos(t) * q, sin(t) * q];
	});
// A flat piece with a rounded edge
const fill = P =>
	P.flatMap((a, i) => {
		const q = P[(i + 1) % P.length];
		const k = Math.ceil(hypot(q[0] - a[0], q[1] - a[1]) / 0.0045 - 0.3);
		return k < 2
			? [a]
			: Array.from({ length: k }, (_, j) => [mix(a[0], q[0], j / k), mix(a[1], q[1], j / k)]);
	}); // long edges get points in between, so a flat piece can follow a curve
function plate(b, P, o = {}) {
	P = fill(ccw(P));
	const { z = 0, h = 0.003, e = 0.001, dome = 0, c = G(0), side = c, at = [0, 0], back = 1 } = o;
	const n = P.length;
	const R = max(...P.map(p => hypot(p[0] - at[0], p[1] - at[1])));
	const inn = 1 - e / R;
	const L = [
		[1, 0],
		[1, max(0.0002, h - e)],
		[mix(1, inn, 0.3), h - e * 0.3],
		[inn, h],
	];
	const p = (i, k, y) => {
		const q = P[i % n];
		return [at[0] + (q[0] - at[0]) * k, at[1] + (q[1] - at[1]) * k, z + y];
	};
	b.grid(
		(u, v) => {
			const [k, y] = L[Math.round(v * 3)];
			return p(Math.round(u * n), k, y);
		},
		n,
		3,
		{ raw: 1, flip: false, col: side },
	);
	const rows = max(dome ? 4 : 1, min(8, Math.round(R / 0.005)));
	b.grid(
		(u, v) => {
			const k = (1 - v) * inn;
			return p(Math.round(u * n), k, h + dome * (1 - (1 - v) ** 2));
		},
		n,
		rows,
		{ raw: 1, flip: false, col: c },
	);
	if (back)
		b.grid((u, v) => p(Math.round(u * n), 1 - v, 0), n, max(1, Math.round(rows / 2)), {
			raw: 1,
			flip: true,
			col: side,
		});
}
// A ring of wire lying flat
const ringOn = (b, r, w, o = {}) => {
	const { z = w, c = G(0, METAL), ry = r, nu = 30, nv = 8, x = 0, y = 0, a0 = 0, a1 = TAU } = o;
	const full = a1 - a0 > 6.28;
	b.grid(
		(u, v) => {
			const a = a0 + (a1 - a0) * u;
			const t = v * TAU;
			return [x + cos(a) * (r + cos(t) * w), y + sin(a) * (ry + cos(t) * w), z + sin(t) * w];
		},
		nu,
		nv,
		{ raw: 1, soft: 1, col: c, open: !full },
	);
};

// one item cut and kept
function cut(fn, own) {
	const was = FORM.on;
	FORM.on = false;
	const b = new Builder();
	b.k = 'x';
	b.skin(
		() => [0, 1],
		() => fn(b, own),
	);
	FORM.on = was;
	const s = b.b.x;
	const m = new Map();
	const O = { pos: [], nor: [], reg: [], dye: [], idx: [] };
	for (let i = 0; i < s.idx.length; i += 3) {
		const t = [s.idx[i], s.idx[i + 1], s.idx[i + 2]];
		const f = min(...t);
		const k = s.col[f * 3] + ',' + s.col[f * 3 + 1];
		for (const v of t) {
			const id = v + ',' + k;
			let q = m.get(id);
			if (q === undefined) {
				q = O.reg.length;
				m.set(id, q);
				O.reg.push(Math.round((s.col[f * 3] - 0.001) * 8));
				O.dye.push(Math.round((s.col[f * 3 + 1] - 0.001) * 8));
				O.pos.push(s.pos[v * 3], s.pos[v * 3 + 1], s.pos[v * 3 + 2]);
				O.nor.push(s.nor[v * 3], s.nor[v * 3 + 1], s.nor[v * 3 + 2]);
			}
			O.idx.push(q);
		}
	}
	return { ...O, n: O.reg.length };
}
const item = (n, tag, r, cols, c, fn, more = {}) => {
	const S = [];
	let far = 0;
	return {
		n,
		tag,
		cols,
		c,
		...more,
		get r() {
			if (!far) {
				const P = this.shape().pos;
				for (let i = 0; i < P.length; i += 3) far = max(far, hypot(P[i], P[i + 1]));
			}
			return far;
		},
		shape: own => (S[own ? 1 : 0] ||= cut(fn, !!own)),
	};
};

export const ITEMS = {
	badge: item('Badge', 'Pins', 0.021, ['Main', 'Rim', 'Star'], ['#e0483e', '#ffd98a', '#fff4e6'], b => {
		const P = soft(
			[
				[0, 0.021],
				[0.017, 0.015],
				[0.017, -0.004],
				[0, -0.021],
				[-0.017, -0.004],
				[-0.017, 0.015],
			],
			[0.18, 0.3, 0.5, 0.16, 0.5, 0.3],
			5,
		);
		plate(b, P, { h: 0.0034, e: 0.0012, c: G(1, METAL) });
		plate(
			b,
			P.map(([x, y]) => [x * 0.8, y * 0.8]),
			{ z: 0.003, h: 0.0016, e: 0.0006, dome: 0.001, c: G(0, SHINY), back: 0 },
		);
		plate(
			b,
			soft(starry(5, 0.0085, 0.004), 0.12, 2).map(([x, y]) => [x, y + 0.0008]),
			{ z: 0.005, h: 0.0012, e: 0.0005, c: G(2), at: [0, 0.0008], back: 0 },
		);
	}),
	star: item('Star', 'Shapes', 0.022, ['Main', 'Edge'], ['#ffd83a', '#e8a01a'], b =>
		plate(b, soft(starry(5, 0.023, 0.0112), [0.2, 0.1], 4), {
			h: 0.0042,
			e: 0.0022,
			dome: 0.002,
			c: G(0, SHINY),
			side: G(1),
		}),
	),
	bow: item('Bow', 'Ribbons', 0.034, ['Main', 'Knot'], ['#ff5a8c', '#d93a6e'], b => {
		for (const s of [1, -1]) {
			const L = soft(
				[
					[0.002, 0.003],
					[0.024, 0.016],
					[0.033, 0.012],
					[0.033, -0.01],
					[0.024, -0.014],
					[0.002, -0.003],
				].map(([x, y]) => [x * s, y]),
				[0.1, 0.4, 0.45, 0.45, 0.4, 0.1],
				4,
			);
			plate(b, L, { h: 0.0052, e: 0.0034, dome: 0.003, c: G(0), at: [0.02 * s, 0.001] });
			plate(
				b,
				soft(
					[
						[0.001, -0.002],
						[0.01, -0.004],
						[0.022, -0.03],
						[0.0165, -0.0275],
						[0.0115, -0.033],
					].map(([x, y]) => [x * s, y]),
					[0.1, 0.3, 0.06, 0.06, 0.06],
					3,
				),
				{ h: 0.0026, e: 0.001, c: G(0), at: [0.0115 * s, -0.017] },
			);
		}
		b.blob([0, 0.0005, 0.0046], [0.0062, 0.007, 0.005], { e: 0.75, nu: 18, nv: 12, soft: 1, col: G(1) });
	}),
};
// More drawing tools: turned pieces, bent wire, cut stones, and pieces that stand up from the surface
const lathe = (b, P, c, o = {}) => {
	const { x = 0, y = 0, z = 0, n = 30, ry = 1 } = o;
	b.grid(
		(u, v) => {
			const [r, h] = P[Math.round(v * (P.length - 1))];
			return [x + cos(u * TAU) * r, y + sin(u * TAU) * r * ry, z + h];
		},
		n,
		P.length - 1,
		{ raw: 1, flip: false, col: c },
	);
};
const domed = (r, h, n = 7) =>
	Array.from({ length: n + 1 }, (_, i) => [r * cos(((i / n) * PI) / 2), h * sin(((i / n) * PI) / 2)]);
const wire = (b, P, w, c, z = w, h = w) => {
	P = ccw(P);
	const n = P.length;
	const N = P.map((p, i) => {
		const a = P[(i + n - 1) % n];
		const q = P[(i + 1) % n];
		const l = hypot(q[0] - a[0], q[1] - a[1]) || 1;
		return [(q[1] - a[1]) / l, -(q[0] - a[0]) / l];
	});
	b.grid(
		(u, v) => {
			const i = Math.round(u * n) % n;
			const t = v * TAU;
			return [P[i][0] + N[i][0] * cos(t) * w, P[i][1] + N[i][1] * cos(t) * w, z + sin(t) * h];
		},
		n,
		8,
		{ raw: 1, flip: false, col: c },
	);
};
// flat faces with sharp edges between them, from ring to ring
const cutStone = (b, L, n, c, a0 = 0) => {
	const at = (j, i) => {
		const [r, z, k = 0] = L[j];
		const a = a0 + ((i + k) / n) * TAU;
		return [cos(a) * r, sin(a) * r, z];
	};
	for (let j = 0; j < L.length - 1; j++)
		for (let i = 0; i < n; i++)
			b.grid((u, v) => at(v < 0.5 ? j : j + 1, u < 0.5 ? i : i + 1), 1, 1, {
				raw: 1,
				open: true,
				flip: false,
				col: c,
			});
};
const box = (w, h, k = 0.25, n = 4) =>
	soft(
		[
			[w, h],
			[-w, h],
			[-w, -h],
			[w, -h],
		],
		k,
		n,
	);
const rot = (P, a, x = 0, y = 0) =>
	P.map(([p, q]) => [x + p * cos(a) - q * sin(a), y + p * sin(a) + q * cos(a)]);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0.26, 0.966), V(0, -0.966, 0.26));
const EDGE = new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0));
const drop = (l, w, tip = 0.1, n = 9) => {
	const o = [];
	const f = t => sin(PI * t ** 0.72) * w * (1 - t * tip);
	for (let i = 0; i <= n; i++) o.push([f(i / n), (i / n) * l]);
	for (let i = n - 1; i > 0; i--) o.push([-f(i / n), (i / n) * l]);
	return o;
};
const bolt = [
	[0.004, 0.013],
	[-0.007, -0.001],
	[-0.001, -0.001],
	[-0.004, -0.013],
	[0.007, 0.002],
	[0.001, 0.002],
];

Object.assign(ITEMS, {
	pin: item('Button pin', 'Pins', 0.017, ['Main', 'Band', 'Rim'], ['#3a8fff', '#ffd98a', '#d4d8e4'], b => {
		const top = r => 0.002 + 0.0046 * Math.sqrt(max(0, 1 - (r / 0.0162) ** 2));
		const w = [cos(0.62), sin(0.62)];
		lathe(
			b,
			[
				[0.0165, 0],
				[0.0172, 0.0012],
				[0.0166, 0.0024],
			],
			G(2, METAL),
		);
		lathe(
			b,
			domed(0.0162, 0.0046).map(([r, z]) => [r, z + 0.002]),
			G(0, SHINY),
			{ n: 32 },
		);
		for (const [y0, y1] of [
			[-0.0036, 0.001],
			[0.0032, 0.005],
		])
			b.grid(
				(u, v) => {
					const y = y0 + (y1 - y0) * v;
					const x = (u * 2 - 1) * Math.sqrt(0.0157 ** 2 - y * y);
					return [x * w[0] - y * w[1], x * w[1] + y * w[0], top(hypot(x, y)) + 0.0005];
				},
				14,
				2,
				{ raw: 1, open: true, flip: false, col: G(1, SHINY) },
			);
	}),
	patch: item(
		'Patch',
		'Pins',
		0.03,
		['Cloth', 'Edge', 'Mark'],
		['#2f3a5a', '#f4b03a', '#f4f6ff'],
		(b, own) => {
			plate(b, box(0.024, 0.024, 0.22, 5), { h: 0.0016, e: 0.0005, c: G(0, own ? PICTURE : 0), side: G(1) });
			wire(b, box(0.0238, 0.0238, 0.22, 5), 0.0015, G(1), 0.0014);
			if (!own) plate(b, soft(bolt, 0.06, 2), { z: 0.0014, h: 0.0009, e: 0.0003, c: G(2), back: 0 });
		},
		{ ink: 0.0228 },
	),
	number: item(
		'Number plate',
		'Pins',
		0.03,
		['Plate', 'Edge', 'Number'],
		['#f4f2ea', '#5a6180', '#2a2e3e'],
		(b, own) => {
			plate(b, box(0.029, 0.0165, 0.16, 4), {
				h: 0.0022,
				e: 0.0006,
				c: G(0, own ? PICTURE : SHINY),
				side: G(1),
			});
			wire(b, box(0.0282, 0.0157, 0.16, 4), 0.0011, G(1, METAL), 0.0022);
			if (own) return;
			const seg = (x, y, w, h) =>
				plate(
					b,
					box(w, h, 0.3, 2).map(([p, q]) => [p + x, q + y]),
					{ z: 0.0021, h: 0.0009, e: 0.0003, c: G(2), at: [x, y], back: 0 },
				);
			seg(-0.0085, 0.0085, 0.0058, 0.0014);
			seg(-0.0085, -0.0085, 0.0058, 0.0014);
			seg(-0.0141, 0, 0.0014, 0.0098);
			seg(-0.0029, 0, 0.0014, 0.0098);
			seg(0.0085, 0.0085, 0.0068, 0.0014);
			plate(
				b,
				[
					[0.0155, 0.0085],
					[0.0123, 0.0085],
					[0.0052, -0.0098],
					[0.0085, -0.0098],
				],
				{ z: 0.0021, h: 0.0009, e: 0.0003, c: G(2), at: [0.0104, -0.0007], back: 0 },
			);
		},
		{ ink: 0.0275, tall: 0.56, words: 1 },
	),
	heart: item('Heart', 'Shapes', 0.021, ['Main', 'Edge'], ['#ff5a7a', '#d92f56'], b =>
		plate(
			b,
			Array.from({ length: 40 }, (_, i) => {
				const t = (i / 40) * TAU;
				return [
					0.0205 * sin(t) ** 3,
					(13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) * 0.00125 + 0.0022,
				];
			}),
			{ h: 0.0046, e: 0.0026, dome: 0.003, c: G(0, SHINY), side: G(1), at: [0, -0.0015] },
		),
	),
	gem: item('Gem', 'Shapes', 0.018, ['Stone', 'Setting'], ['#2fd0c0', '#ffd98a'], b => {
		lathe(
			b,
			[
				[0.016, 0],
				[0.0168, 0.0008],
				[0.0168, 0.003],
				[0.0156, 0.0044],
				[0.0142, 0.0044],
			],
			G(1, METAL),
		);
		cutStone(
			b,
			[
				[0.0148, 0.0036],
				[0.0148, 0.0052],
				[0.01, 0.0096, 0.5],
				[0, 0.0096, 0.5],
			],
			8,
			G(0, SHINY),
		);
	}),
	flower: item('Flower', 'Nature', 0.023, ['Petals', 'Middle'], ['#ff9cc4', '#ffd23a'], b => {
		for (let i = 0; i < 5; i++) {
			const a = PI / 2 + (i / 5) * TAU;
			plate(
				b,
				rot(
					soft(
						[
							[0, 0.002],
							[0.008, 0.009],
							[0.014, 0.0078],
							[0.0155, 0.0012],
							[0.0155, -0.0012],
							[0.014, -0.0078],
							[0.008, -0.009],
							[0, -0.002],
						],
						0.42,
						3,
					),
					a,
					cos(a) * 0.0062,
					sin(a) * 0.0062,
				),
				{
					z: 0.0004 + (i % 2) * 0.0005,
					h: 0.0022,
					e: 0.0014,
					dome: 0.0016,
					c: G(0),
					at: [cos(a) * 0.0145, sin(a) * 0.0145],
				},
			);
		}
		lathe(b, [[0.0062, 0.001], ...domed(0.0062, 0.004, 5).map(([r, z]) => [r, z + 0.0028])], G(1));
	}),
	leaf: item('Leaf', 'Nature', 0.026, ['Leaf', 'Vein'], ['#4fae5a', '#d6f0a0'], b => {
		plate(
			b,
			drop(0.046, 0.0125, 0.35, 12).map(([x, y]) => [x, y - 0.021]),
			{ h: 0.002, e: 0.0012, dome: 0.0022, c: G(0), at: [0, -0.002] },
		);
		plate(
			b,
			[
				[0.0011, -0.0275],
				[0.0009, 0.01],
				[0, 0.019],
				[-0.0009, 0.01],
				[-0.0011, -0.0275],
			],
			{ z: 0.0024, h: 0.0022, e: 0.0004, c: G(1), at: [0, -0.006] },
		);
	}),
	feather: item(
		'Feather',
		'Nature',
		0.032,
		['Feather', 'Tip', 'Quill'],
		['#f4f6ff', '#3ab0d8', '#c9b48a'],
		b => {
			const P = [
				[0.0012, -0.018],
				[0.0075, -0.012],
				[0.0098, 0.0],
				[0.0052, 0.0015],
				[0.0096, 0.006],
				[0.0085, 0.017],
				[0.0042, 0.0265],
				[0, 0.031],
				[-0.0042, 0.0265],
				[-0.0076, 0.016],
				[-0.0082, 0.004],
				[-0.004, 0.002],
				[-0.0076, -0.003],
				[-0.006, -0.0125],
				[-0.0012, -0.018],
			];
			plate(b, soft(P, 0.22, 3), {
				h: 0.0018,
				e: 0.001,
				dome: 0.0012,
				c: (u, v, x, y) => G(y > 0.0145 ? 1 : 0),
				at: [0, 0.006],
			});
			b.tube(
				[
					[0, -0.031, 0.002],
					[0, -0.01, 0.0036],
					[0, 0.025, 0.0034],
				],
				[
					[0, 0.0012],
					[1, 0.0004],
				],
				{ nu: 8, nv: 10, soft: 1, col: G(2) },
			);
		},
	),
	shell: item('Shell', 'Nature', 0.021, ['Shell', 'Base'], ['#ffc2ae', '#fff0e0'], b => {
		const n = 7;
		b.grid(
			(u, v) => {
				const a = -1.12 + 2.24 * u;
				const w = abs(cos(u * n * PI));
				const r = (0.0305 + 0.0018 * w) * v;
				const z = sin(PI * min(1, 0.12 + v * 0.8)) * (0.0078 + 0.0026 * w * v);
				return [sin(a) * r, cos(a) * r - 0.0135, z];
			},
			56,
			9,
			{ raw: 1, open: true, flip: false, col: G(0) },
		);
		plate(
			b,
			soft(
				[
					[0.0085, -0.0135],
					[0.007, -0.0195],
					[-0.007, -0.0195],
					[-0.0085, -0.0135],
					[0, -0.008],
				],
				0.3,
				3,
			),
			{ h: 0.0052, e: 0.002, c: G(1), at: [0, -0.0148] },
		);
	}),
	paw: item('Paw print', 'Nature', 0.021, ['Paw', 'Edge'], ['#ff9cba', '#e0648c'], b => {
		plate(
			b,
			soft(
				[
					[0, 0.004],
					[0.0095, -0.002],
					[0.0125, -0.012],
					[0.005, -0.014],
					[0, -0.0125],
					[-0.005, -0.014],
					[-0.0125, -0.012],
					[-0.0095, -0.002],
				],
				0.36,
				4,
			),
			{ h: 0.0034, e: 0.002, dome: 0.002, c: G(0), side: G(1), at: [0, -0.0065] },
		);
		for (const [x, y, a] of [
			[-0.0145, 0.005, 0.45],
			[-0.0055, 0.0125, 0.12],
			[0.0055, 0.0125, -0.12],
			[0.0145, 0.005, -0.45],
		])
			plate(b, rot(roundP(0.0043, 18, 0.006), a, x, y), {
				h: 0.0032,
				e: 0.0018,
				dome: 0.0018,
				c: G(0),
				side: G(1),
				at: [x, y],
			});
	}),
	ribbon: item(
		'Ribbon',
		'Ribbons',
		0.034,
		['Main', 'Middle', 'Tails'],
		['#5a7aff', '#fff4e6', '#3a52c8'],
		b => {
			for (const s of [1, -1])
				plate(
					b,
					rot(
						[
							[0.0062, 0],
							[-0.0062, 0],
							[-0.0062, -0.033],
							[0, -0.028],
							[0.0062, -0.033],
						],
						s * 0.26,
						s * 0.003,
						0.004,
					),
					{ h: 0.0016, e: 0.0005, c: G(2), at: [s * 0.007, -0.011] },
				);
			const W = 14;
			plate(
				b,
				Array.from({ length: W * 6 }, (_, i) => {
					const a = (i / (W * 6)) * TAU;
					const r = 0.0172 + 0.0014 * cos(a * W);
					return [cos(a) * r, sin(a) * r + 0.008];
				}),
				{ z: 0.0014, h: 0.003, e: 0.0014, c: G(0), at: [0, 0.008] },
			);
			lathe(
				b,
				[
					[0.0105, 0.004],
					[0.0105, 0.0056],
					[0.0096, 0.0064],
					[0, 0.007],
				],
				G(1),
				{ y: 0.008 },
			);
		},
	),
	strap: item(
		'Strap',
		'Straps',
		0.042,
		['Strap', 'Stitches', 'Metal'],
		['#3a3040', '#e8c49a', '#d4d8e4'],
		b => {
			plate(b, box(0.04, 0.0082, 0.1, 3), { h: 0.0026, e: 0.0008, c: G(0) });
			for (const s of [1, -1])
				for (let i = 0; i < 9; i++)
					plate(
						b,
						box(0.0024, 0.00045, 0.2, 1).map(([x, y]) => [x + (i - 4) * 0.0082, y + s * 0.006]),
						{ z: 0.0024, h: 0.0006, e: 0.0002, c: G(1), at: [(i - 4) * 0.0082, s * 0.006], back: 0 },
					);
			for (const x of [-0.031, 0.031])
				lathe(
					b,
					[[0.0028, 0.0024], ...domed(0.0026, 0.0016, 4).map(([r, z]) => [r, z + 0.003])],
					G(2, METAL),
					{ x, n: 16 },
				);
		},
	),
	buckle: item('Buckle', 'Straps', 0.032, ['Strap', 'Metal'], ['#5a3a2c', '#ffd98a'], b => {
		plate(b, box(0.03, 0.0088, 0.1, 3), { h: 0.0024, e: 0.0008, c: G(0) });
		wire(
			b,
			box(0.013, 0.0128, 0.22, 5).map(([x, y]) => [x - 0.002, y]),
			0.0019,
			G(1, METAL),
			0.004,
		);
		plate(
			b,
			box(0.0128, 0.0013, 0.4, 3).map(([x, y]) => [x + 0.001, y]),
			{ z: 0.003, h: 0.0032, e: 0.001, c: G(1, METAL), at: [0.001, 0] },
		);
		plate(
			b,
			box(0.0024, 0.0108, 0.2, 3).map(([x, y]) => [x + 0.0195, y]),
			{ h: 0.0044, e: 0.001, c: G(0), at: [0.0195, 0] },
		);
	}),
	spike: item(
		'Spike',
		'Metal',
		0.012,
		['Metal', 'Base'],
		['#d4d8e4', '#8a90a8'],
		b => {
			lathe(
				b,
				[
					[0.0098, 0],
					[0.01, 0.002],
					[0.0086, 0.0034],
					[0.007, 0.0034],
				],
				G(1, METAL),
			);
			lathe(
				b,
				[
					[0.007, 0.003],
					[0.0048, 0.012],
					[0.002, 0.0225],
					[0.0007, 0.0262],
					[0, 0.0268],
				],
				G(0, METAL),
			);
		},
		{ stiff: 1, high: 0.026 },
	),
	stud: item('Stud', 'Metal', 0.011, ['Metal', 'Base'], ['#ffd98a', '#c98a3a'], b => {
		cutStone(
			b,
			[
				[0.013, 0],
				[0.013, 0.0016],
			],
			4,
			G(1, METAL),
			PI / 4,
		);
		cutStone(
			b,
			[
				[0.013, 0.0016],
				[0.002, 0.0084],
				[0, 0.0084],
			],
			4,
			G(0, METAL),
			PI / 4,
		);
	}),
	ring: item('Ring', 'Metal', 0.018, ['Metal', 'Strap'], ['#d4d8e4', '#3a3040'], b => {
		ringOn(b, 0.0135, 0.0019, { y: -0.004, z: 0.003, c: G(0, METAL) });
		plate(
			b,
			box(0.0052, 0.0072, 0.25, 3).map(([x, y]) => [x, y + 0.01]),
			{ h: 0.0056, e: 0.0018, c: G(1), at: [0, 0.01] },
		);
		lathe(b, domed(0.002, 0.0012, 3), G(0, METAL), { y: 0.0118, z: 0.0056, n: 12 });
	}),
	screw: item('Screw', 'Metal', 0.014, ['Metal', 'Slot'], ['#b9bfd0', '#3a3f52'], b => {
		lathe(
			b,
			[
				[0.0136, 0],
				[0.0138, 0.0008],
				[0.0132, 0.0018],
				[0.0092, 0.0018],
			],
			G(0, METAL),
		);
		plate(b, roundP(0.0104, 6), { z: 0.0014, h: 0.0058, e: 0.001, c: G(0, METAL) });
		for (const a of [0, PI / 2])
			plate(b, rot(box(0.006, 0.0012, 0.2, 2), a + 0.3), {
				z: 0.007,
				h: 0.0004,
				e: 0.0001,
				c: G(1),
				back: 0,
			});
	}),
	zip: item('Zip pull', 'Metal', 0.024, ['Metal', 'Pull'], ['#d4d8e4', '#ff5a3c'], b => {
		plate(
			b,
			soft(
				[
					[0.0062, 0.019],
					[0.0074, 0.006],
					[-0.0074, 0.006],
					[-0.0062, 0.019],
				],
				0.28,
				4,
			),
			{ h: 0.004, e: 0.0014, c: G(0, METAL), at: [0, 0.012] },
		);
		ringOn(b, 0.0034, 0.0011, { y: 0.005, z: 0.005, nu: 18, c: G(0, METAL) });
		plate(
			b,
			soft(
				[
					[0.004, 0.003],
					[0.0056, -0.018],
					[0.003, -0.0225],
					[-0.003, -0.0225],
					[-0.0056, -0.018],
					[-0.004, 0.003],
				],
				0.3,
				4,
			),
			{ z: 0.0022, h: 0.0032, e: 0.001, c: G(1, SHINY), at: [0, -0.01] },
		);
	}),
	bell: item(
		'Bell',
		'Charms',
		0.017,
		['Bell', 'Slot'],
		['#ffd21f', '#4a3420'],
		b => {
			b.blob([0, -0.002, 0.0115], 0.0118, { nu: 26, nv: 20, soft: 1, col: G(0, METAL) });
			b.in(new THREE.Matrix4().makeTranslation(0, -0.002, 0.0115), () => {
				b.grid(
					(u, v) => {
						const a = u * TAU;
						const w = v * TAU;
						return [
							cos(a) * (0.0117 + cos(w) * 0.0011),
							sin(w) * 0.0013,
							sin(a) * (0.0117 + cos(w) * 0.0011),
						];
					},
					30,
					8,
					{ raw: 1, soft: 1, col: G(0, METAL) },
				);
				b.blob([0, -0.0062, 0.0088], [0.0062, 0.001, 0.0024], { nu: 14, nv: 8, soft: 1, col: G(1) });
			});
			ringOn(b, 0.0034, 0.0011, { y: 0.0118, z: 0.0105, nu: 18, c: G(0, METAL) });
		},
		{ stiff: 1, high: 0.022 },
	),
	keys: item('Key ring', 'Charms', 0.032, ['Metal', 'Tag'], ['#d4d8e4', '#ff5a3c'], b => {
		const A = -0.2;
		const at = (x, y) => rot([[x, y]], A, 0, 0.011)[0];
		ringOn(b, 0.0092, 0.0011, { y: 0.019, z: 0.003, c: G(0, METAL) });
		wire(b, rot(roundP(0.0052, 20), A, ...at(0, -0.0052)), 0.0015, G(0, METAL), 0.0027);
		for (const [x, y, w, h] of [
			[0, -0.021, 0.0013, 0.011],
			[0.003, -0.0265, 0.0026, 0.0013],
			[0.0026, -0.0305, 0.0022, 0.0013],
		])
			plate(
				b,
				rot(
					box(w, h, 0.15, 2).map(([p, q]) => [p + x, q + y]),
					A,
					0,
					0.011,
				),
				{ z: 0.0012, h: 0.0026, e: 0.0007, c: G(0, METAL), at: at(x, y) },
			);
		plate(
			b,
			rot(
				soft(
					[
						[0.0045, 0.002],
						[0.0062, -0.003],
						[0.0062, -0.023],
						[-0.0062, -0.023],
						[-0.0062, -0.003],
						[-0.0045, 0.002],
					],
					0.3,
					4,
				),
				0.38,
				0.003,
				0.011,
			),
			{ z: 0.004, h: 0.0024, e: 0.0009, c: G(1), at: rot([[0, -0.0105]], 0.38, 0.003, 0.011)[0] },
		);
	}),
	plush: item(
		'Plush',
		'Charms',
		0.032,
		['Cloth', 'Belly', 'Buttons'],
		['#6fb8b0', '#f6e6c4', '#4a3a44'],
		b => {
			const o = { soft: 1, nu: 26, nv: 20 };
			b.blob([0, -0.0125, 0.0115], [0.0155, 0.014, 0.0112], { ...o, col: G(0) });
			b.blob([0, 0.0085, 0.0125], [0.015, 0.0125, 0.0112], { ...o, col: G(0) });
			b.blob([0, -0.013, 0.017], [0.01, 0.0095, 0.0068], { ...o, col: G(1) });
			for (const s of [1, -1]) {
				b.blob([s * 0.0112, 0.02, 0.0112], [0.0058, 0.0058, 0.004], { ...o, nu: 18, nv: 14, col: G(0) });
				b.blob([s * 0.0112, 0.0202, 0.0136], [0.0034, 0.0034, 0.0024], { ...o, nu: 14, nv: 10, col: G(1) });
				b.blob([s * 0.015, -0.008, 0.015], [0.005, 0.0072, 0.005], { ...o, nu: 16, nv: 12, col: G(0) });
				b.blob([s * 0.0092, -0.025, 0.016], [0.0062, 0.005, 0.0072], { ...o, nu: 16, nv: 12, col: G(0) });
				lathe(
					b,
					[
						[0.0024, 0],
						[0.0024, 0.001],
						[0.0018, 0.0015],
						[0, 0.0015],
					],
					G(2, SHINY),
					{ x: s * 0.0062, y: 0.0095, z: 0.0222, n: 14 },
				);
			}
			b.blob([0, 0.005, 0.0226], [0.0054, 0.004, 0.0026], { ...o, nu: 16, nv: 12, col: G(1) });
			b.blob([0, 0.0064, 0.025], [0.002, 0.0014, 0.001], { ...o, nu: 12, nv: 8, col: G(2) });
		},
		{ stiff: 1, high: 0.024 },
	),
	pouch: item(
		'Pouch',
		'Things',
		0.03,
		['Pouch', 'Flap', 'Button'],
		['#c98a5a', '#8a5636', '#ffd98a'],
		b => {
			b.blob([0, -0.002, 0.0085], [0.0225, 0.0195, 0.01], {
				e1: 0.42,
				e2: 0.42,
				nu: 32,
				nv: 18,
				soft: 1,
				col: G(0),
			});
			plate(
				b,
				soft(
					[
						[0.0238, 0.019],
						[0.0238, -0.002],
						[0.012, -0.0085],
						[-0.012, -0.0085],
						[-0.0238, -0.002],
						[-0.0238, 0.019],
					],
					[0.14, 0.3, 0.3, 0.3, 0.3, 0.14],
					4,
				),
				{ z: 0.0172, h: 0.0028, e: 0.0012, c: G(1), at: [0, 0.006] },
			);
			plate(
				b,
				box(0.0238, 0.0095, 0.2, 3).map(([x, y]) => [x, y + 0.0095]),
				{ z: 0.001, h: 0.0165, e: 0.001, c: G(1), at: [0, 0.0095] },
			);
			lathe(b, [[0.003, 0], ...domed(0.003, 0.0016, 4).map(([r, z]) => [r, z + 0.0006])], G(2, METAL), {
				y: -0.004,
				z: 0.0198,
				n: 18,
			});
		},
		{ stiff: 1, high: 0.02 },
	),
	goggles: item(
		'Goggles',
		'Things',
		0.046,
		['Frame', 'Glass', 'Strap'],
		['#d4a45a', '#3ad0e8', '#4a3228'],
		b => {
			for (const s of [1, -1]) {
				lathe(
					b,
					[
						[0.0195, 0],
						[0.0195, 0.0095],
						[0.0184, 0.012],
						[0.0156, 0.012],
						[0.015, 0.0098],
					],
					G(0, METAL),
					{ x: s * 0.0215, n: 34 },
				);
				lathe(b, domed(0.0154, 0.0034, 5), G(1, SHINY), { x: s * 0.0215, z: 0.0094, n: 34 });
				lathe(
					b,
					[
						[0.0193, 0.0022],
						[0.0206, 0.0032],
						[0.0206, 0.0052],
						[0.0193, 0.0062],
					],
					G(2),
					{ x: s * 0.0215, n: 34 },
				);
				plate(
					b,
					box(0.0062, 0.0072, 0.2, 3).map(([x, y]) => [x + s * 0.0445, y]),
					{ h: 0.003, e: 0.0008, c: G(2), at: [s * 0.0445, 0] },
				);
			}
			b.tube(
				[
					[-0.006, 0.004, 0.0068],
					[0, 0.0062, 0.0088],
					[0.006, 0.004, 0.0068],
				],
				0.0026,
				{ nu: 12, nv: 10, soft: 1, col: G(0, METAL) },
			);
		},
		{ stiff: 1, high: 0.012, level: 1 },
	),
	mask: item(
		'Half mask',
		'Things',
		0.046,
		['Left', 'Right', 'Trim'],
		['#e8582a', '#2f3a5a', '#ffd98a'],
		b => {
			const H = s =>
				soft(
					[
						[0, 0.0085],
						[0.013, 0.015],
						[0.042, 0.0205],
						[0.035, -0.001],
						[0.02, -0.012],
						[0.0055, -0.0085],
						[0, -0.002],
					].map(([x, y]) => [x * s, y]),
					[0, 0.3, 0.16, 0.3, 0.4, 0.4, 0],
					4,
				);
			for (const s of [1, -1]) {
				plate(b, H(s), {
					h: 0.004,
					e: 0.0014,
					dome: 0.003,
					c: G(s > 0 ? 1 : 0),
					side: G(2),
					at: [s * 0.019, 0.003],
				});
				plate(
					b,
					soft(
						[
							[0.0085, 0.001],
							[0.018, 0.0075],
							[0.0285, 0.0085],
							[0.019, -0.0015],
						].map(([x, y]) => [x * s, y]),
						0.3,
						4,
					),
					{ z: 0.0052, h: 0.0024, e: 0.0005, c: G(2, SHINY), at: [s * 0.0185, 0.004], back: 0 },
				);
			}
			plate(
				b,
				soft(
					[
						[0, 0.0135],
						[0.0046, 0.004],
						[0, -0.0065],
						[-0.0046, 0.004],
					],
					0.2,
					3,
				),
				{ z: 0.003, h: 0.004, e: 0.0014, c: G(2, METAL), at: [0, 0.0036] },
			);
		},
		{ stiff: 1, high: 0.01, level: 1 },
	),
	lamp: item(
		'Small lamp',
		'Things',
		0.021,
		['Body', 'Light', 'Rim'],
		['#3a4058', '#fff2a8', '#d4d8e4'],
		b => {
			lathe(
				b,
				[
					[0.0185, 0],
					[0.0185, 0.004],
					[0.016, 0.0062],
					[0.016, 0.013],
					[0.015, 0.013],
				],
				G(0),
				{ n: 32 },
			);
			lathe(
				b,
				[
					[0.016, 0.0124],
					[0.0192, 0.0136],
					[0.0192, 0.0172],
					[0.0178, 0.0184],
					[0.0156, 0.0184],
					[0.015, 0.016],
				],
				G(2, METAL),
				{ n: 32 },
			);
			lathe(b, domed(0.0153, 0.0036, 5), G(1, GLOW), { z: 0.0162, n: 32 });
		},
		{ stiff: 1, high: 0.02 },
	),
	cable: item('Cable', 'Things', 0.044, ['Cable', 'Plug'], ['#ff8a2e', '#d4d8e4'], b => {
		b.tube(
			[
				[-0.036, -0.01],
				[-0.024, -0.01],
				[-0.012, -0.002],
				[0, 0.012],
				[0.012, 0.002],
				[0.012, -0.012],
				[0.024, -0.013],
				[0.036, 0.004],
			].map(([x, y]) => [x, y, 0.0036]),
			0.0032,
			{ nu: 14, nv: 60, soft: 1, col: G(0) },
		);
		for (const [x, y, a] of [
			[-0.0375, -0.01, 0],
			[0.0368, 0.0052, 1.0],
		])
			plate(b, rot(box(0.0058, 0.0052, 0.25, 3), a, x, y), {
				h: 0.008,
				e: 0.0016,
				c: G(1, METAL),
				at: [x, y],
			});
	}),
	plaster: item('Plaster', 'Things', 0.023, ['Plaster', 'Pad'], ['#f0b890', '#fbe0c8'], b => {
		plate(b, box(0.022, 0.0074, 0.22, 6), { h: 0.0011, e: 0.0005, c: G(0) });
		plate(b, box(0.0066, 0.0064, 0.16, 3), { z: 0.0009, h: 0.0011, e: 0.0005, c: G(1), back: 0 });
		for (const s of [1, -1])
			for (const [x, y] of [
				[0.0115, 0.0028],
				[0.0115, -0.0028],
				[0.0155, 0],
			])
				lathe(
					b,
					[
						[0.0008, 0.0011],
						[0.0008, 0.00135],
						[0, 0.00135],
					],
					G(1),
					{ x: s * x, y, n: 8 },
				);
	}),
	bandage: item('Bandage', 'Things', 0.034, ['Cloth', 'Edge'], ['#f8f4ec', '#d8ccb4'], b => {
		[
			[-0.0098, 0.05],
			[0.0004, -0.05],
			[0.0104, 0.04],
			[-0.0046, 0.3],
		].forEach(([y, a], i) =>
			plate(b, rot(box(0.0315 - i * 0.0012, 0.0062, 0.06, 2), a, 0, y), {
				z: i * 0.0008,
				h: 0.0014,
				e: 0.0006,
				c: G(i % 2),
				side: G(1),
				at: [0, y],
			}),
		);
		plate(
			b,
			rot(
				[
					[0.0046, 0],
					[-0.0046, 0],
					[-0.004, -0.017],
					[0.0006, -0.014],
					[0.0046, -0.018],
				],
				-0.5,
				0.019,
				-0.006,
			),
			{ z: 0.003, h: 0.0014, e: 0.0006, c: G(0), side: G(1), at: [0.015, -0.0135] },
		);
	}),
	wing: item(
		'Small wing',
		'Parts',
		0.046,
		['Feathers', 'Tips'],
		['#ffffff', '#b4c4ff'],
		b =>
			b.in(new THREE.Matrix4().makeRotationY(-0.42), () => {
				const one = (l, w, a, x, y, o) =>
					plate(b, rot(drop(l, w, 0.1, 9), a - PI / 2, x, y), {
						h: 0.0026,
						e: 0.0016,
						dome: 0.001,
						at: rot([[0, l * 0.5]], a - PI / 2, x, y)[0],
						...o,
					});
				[
					[0.044, 0.0092, 1.18],
					[0.046, 0.0092, 0.86],
					[0.042, 0.0088, 0.54],
					[0.035, 0.0082, 0.22],
					[0.026, 0.0074, -0.12],
				].forEach(([l, w, a], i) =>
					one(l, w, a, -0.006, -0.002, { z: 0.003 + i * 0.0014, c: G(0), side: G(1) }),
				);
				one(0.026, 0.0082, 0.72, -0.01, -0.006, {
					z: 0.009,
					h: 0.0036,
					e: 0.0022,
					dome: 0.0014,
					c: G(0),
					side: G(1),
				});
			}),
		{ stiff: 1, high: 0.02 },
	),
	horn: item(
		'Horn',
		'Parts',
		0.024,
		['Horn', 'Tip'],
		['#f0e2c8', '#7a5a4a'],
		b => {
			lathe(
				b,
				[
					[0.0112, -0.004],
					[0.0112, 0.0012],
					[0.0098, 0.003],
					[0.008, 0.003],
				],
				G(1),
			);
			b.tube(
				[
					[0, 0, 0.001],
					[0, 0.001, 0.013],
					[0, 0.006, 0.0245],
					[0, 0.015, 0.0345],
					[0, 0.027, 0.041],
				],
				[
					[0, 0.0088],
					[0.35, 0.0072],
					[0.75, 0.0036],
					[1, 0.0006],
				],
				{ nu: 18, nv: 22, soft: 1, col: (u, v) => G(v > 0.68 ? 1 : 0) },
			);
		},
		{ stiff: 1, high: 0.04, look: [0.8, -0.42, 0.4] },
	),
	ear: item(
		'Ear',
		'Parts',
		0.024,
		['Fur', 'Inside'],
		['#8a5a3a', '#ffc8c0'],
		b => {
			const P = soft(
				[
					[0.019, 0],
					[0.0165, 0.017],
					[0.002, 0.041],
					[-0.006, 0.039],
					[-0.0185, 0.017],
					[-0.019, 0],
				],
				[0.06, 0.42, 0.34, 0.34, 0.42, 0.06],
				5,
			);
			b.in(UP, () => {
				plate(
					b,
					P.map(([x, y]) => [x, y - 0.005]),
					{ z: -0.005, h: 0.008, e: 0.0046, dome: 0.0006, c: G(0), at: [0, 0.011] },
				);
				plate(
					b,
					P.map(([x, y]) => [x * 0.66, y * 0.76 - 0.003]),
					{ z: 0.0024, h: 0.0016, e: 0.0006, c: G(1), at: [0, 0.009], back: 0 },
				);
			});
		},
		{ stiff: 1, high: 0.036, look: [0.32, -0.86, 0.34] },
	),
	fin: item(
		'Fin',
		'Parts',
		0.024,
		['Fin', 'Edge'],
		['#4a86c8', '#bfe4ff'],
		b => {
			const P = soft(
				[
					[0.02, -0.004],
					[0.012, 0.013],
					[-0.017, 0.033],
					[-0.012, 0.013],
					[-0.02, -0.004],
				],
				[0.06, 0.4, 0.3, 0.4, 0.06],
				5,
			);
			b.in(EDGE, () => {
				for (const s of [1, -1])
					b.in(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : PI), () =>
						plate(
							b,
							P.map(([x, y]) => [x * s, y]),
							{ h: 0.0034, e: 0.0026, c: G(0), side: G(1), at: [0, 0.008], back: 0 },
						),
					);
			});
		},
		{ stiff: 1, high: 0.032, look: [0.86, -0.36, 0.34] },
	),
});
// The groups on the page, in order
export const GROUPS = ['Pins', 'Shapes', 'Ribbons', 'Nature', 'Charms', 'Metal', 'Straps', 'Things', 'Parts'];
