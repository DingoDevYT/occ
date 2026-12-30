// Faces: markings, irises, and everything worn on the head, up to whole replacement heads
import { inkTo } from './ink.js';
import * as THREE from 'three';
import { take, give, lend } from './canvas.js';
import { REGIONS } from './shade.js';
import { TAU, PI, spow } from '../js/geo.js';
import { solid, R, both } from './gear.js';
import { H, clamp, lerp, smooth, bump, ctx } from './avatar.js';
const { sin, cos, abs, min, max, hypot, sqrt, atan2 } = Math;
const mat = (p = [0, 0, 0], r = [0, 0, 0], s = 1) =>
	new THREE.Matrix4().compose(
		new THREE.Vector3(...p),
		new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
		new THREE.Vector3(...(Array.isArray(s) ? s : [s, s, s])),
	);
const cache = new WeakMap();

export function frame(B) {
	let F = cache.get(B);
	if (F) return F;
	const I = B.prims.find(p => /Iris/.test(p.name));
	const S = B.prims.find(p => /Face_00_SKIN/.test(p.name) && p.n > 400);
	const c = [0, 0, 0];
	let n = 0;
	for (let i = 0; i < I.n; i++)
		if (I.pos[i * 3] > 0) {
			for (let k = 0; k < 3; k++) c[k] += I.pos[i * 3 + k];
			n++;
		}
	const e = c.map(v => v / n);
	let chin = 9;
	const V = [];
	for (let i = 0; i < S.n; i++) {
		const x = S.pos[i * 3];
		const y = S.pos[i * 3 + 1];
		const z = S.pos[i * 3 + 2];
		if (abs(x) < 0.012 && z > e[2] - 0.03) chin = min(chin, y);
		const zz = z - (e[2] - 0.08);
		V.push([atan2(x, zz), y, hypot(x, zz)]);
	}
	const root = B.prims.find(p => /Face_00_SKIN/.test(p.name) && p.n < 300);
	let er = 0;
	if (root)
		for (let i = 0; i < root.n; i++)
			if (root.pos[i * 3] > 0 && abs(root.pos[i * 3 + 2] - e[2] + 0.072) < 0.0035)
				er = max(er, root.pos[i * 3 + 1] - e[1]); // er: how high the ear starts at the head, above the eyes
	F = {
		er: clamp(er - 0.001, 0.004, 0.013),
		ex: e[0],
		ey: e[1],
		ez: e[2],
		chin,
		my: lerp(e[1], chin, 0.66),
		c: [0, e[1] + 0.044, e[2] - 0.085],
		az: e[2] - 0.08,
	};
	F.skin = (th, y, off = 0) => {
		let w = 1e-9;
		let r = 0;
		for (const v of V) {
			const a = v[0] - th;
			const d = (a * 0.085) ** 2 + (v[1] - y) ** 2;
			const k = Math.exp(-d / 0.00011);
			w += k;
			r += k * v[2];
		}
		const q = (w > 1e-5 ? r / w : 0.085) + off;
		return [sin(th) * q, y, F.az + cos(th) * q];
	};
	cache.set(B, F);
	return F;
}
const headIds = [H('C_Head')];
const head = (key, fn, more) =>
	solid(
		key,
		'cloth',
		headIds,
		b =>
			b.skin(
				() => [0, 1],
				() => fn(b),
			),
		{ space: 'head', ...more },
	);

const S = 1024;
const BOX = { w: 0.2, up: 0.152, dn: 0.02 };
const path = (g, p, close) => {
	g.beginPath();
	const n = p.length;
	if (close) {
		g.moveTo((p[0][0] + p[n - 1][0]) / 2, (p[0][1] + p[n - 1][1]) / 2);
		for (let i = 0; i < n; i++) {
			const a = p[i];
			const b = p[(i + 1) % n];
			g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
		}
		g.closePath();
	} else {
		g.moveTo(...p[0]);
		for (let i = 1; i < n - 1; i++)
			g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
		g.lineTo(...p[n - 1]);
	}
};
const poly = (g, p) => {
	g.beginPath();
	p.forEach(q => g.lineTo(q[0], q[1]));
	g.closePath();
	g.fill();
};
const dot = (g, x, y, r, q = r) => {
	g.beginPath();
	g.ellipse(x, y, r, q, 0, 0, TAU);
	g.fill();
};
const brush = (g, p, w, c) => {
	// a stroke that swells and tapers
	const n = 24;
	const at = t => {
		const k = t * (p.length - 1);
		const i = min(p.length - 2, Math.floor(k));
		const f = k - i;
		const a = p[max(0, i - 1)];
		const b = p[i];
		const d = p[i + 1];
		const e = p[min(p.length - 1, i + 2)];
		const h = (A, B, C, D) =>
			0.5 * (2 * B + (C - A) * f + (2 * A - 5 * B + 4 * C - D) * f * f + (3 * B - A - 3 * C + D) * f * f * f);
		return [h(a[0], b[0], d[0], e[0]), h(a[1], b[1], d[1], e[1])];
	};
	const L = [];
	const Q = [];
	for (let i = 0; i <= n; i++) {
		const t = i / n;
		const a = at(max(0, t - 0.02));
		const b = at(min(1, t + 0.02));
		const q = at(t);
		const dx = b[0] - a[0];
		const dy = (b[1] - a[1]) * 0.47;
		const l = hypot(dx, dy) || 1;
		const r = w * sqrt(max(0, sin(PI * min(1, 0.06 + t * 0.94)))) * 0.5;
		L.push([q[0] - (dy / l) * r, q[1] + (((dx / l) * r) / 0.47) * 0.62]);
		Q.push([q[0] + (dy / l) * r, q[1] - (((dx / l) * r) / 0.47) * 0.62]);
	}
	g.fillStyle = c;
	poly(g, [...L, ...Q.reverse()]);
};
const each = (g, fn) => {
	for (const s of [1, -1]) {
		g.save();
		g.scale(s, 1);
		fn(s);
		g.restore();
	}
};
const soft = (g, x, y, rx, ry, c, a) => {
	g.save();
	g.translate(x, y);
	g.scale(rx, ry);
	const G = g.createRadialGradient(0, 0, 0, 0, 0, 1);
	const n = parseInt(new THREE.Color(c).getHexString(), 16);
	const k = `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},`;
	G.addColorStop(0, k + a + ')');
	G.addColorStop(0.55, k + a * 0.62 + ')');
	G.addColorStop(1, k + '0)');
	g.fillStyle = G;
	g.fillRect(-1, -1, 2, 2);
	g.restore();
};
const star = (g, x, y, r, k = 0.42, n = 5, rot = 0) =>
	poly(
		g,
		Array.from({ length: n * 2 }, (_, i) => {
			const a = -PI / 2 + rot + (i / n) * PI;
			const q = i % 2 ? r * k : r;
			return [x + cos(a) * q, y + sin(a) * q];
		}),
	);
const heart = (g, x, y, s) => {
	g.beginPath();
	g.moveTo(x, y + s);
	g.bezierCurveTo(x - s * 1.6, y - s * 0.05, x - s * 0.85, y - s * 1.15, x, y - s * 0.38);
	g.bezierCurveTo(x + s * 0.85, y - s * 1.15, x + s * 1.6, y - s * 0.05, x, y + s);
	g.fill();
};
const plaster = (g, x, y, r, w, h, b) => {
	g.save();
	g.translate(x, y);
	g.scale(1, 0.47);
	g.rotate(r);
	g.fillStyle = b;
	g.beginPath();
	g.roundRect(-w, -h, w * 2, h * 2, h);
	g.fill();
	g.fillStyle = '#ffffff66';
	g.fillRect(-w * 0.34, -h, w * 0.68, h * 2);
	g.restore();
};
// name: [label, draw(g, line, paint)]
export const MARKS = {
	freckles: [
		'Freckles',
		(g, a) => {
			g.fillStyle = a;
			g.globalAlpha *= 0.6;
			each(g, s =>
				[
					[0.78, 0.34, 0.03],
					[1.02, 0.27, 0.036],
					[1.26, 0.36, 0.03],
					[0.92, 0.46, 0.026],
					[1.16, 0.5, 0.03],
					[0.58, 0.44, 0.022],
					[0.24, 0.4, 0.022],
				].forEach(([x, y, r], i) =>
					dot(g, x + (s < 0 ? 0.05 * (i % 2) : 0), y + (s < 0 ? 0.03 : 0), r, r * 0.55),
				),
			);
		},
	],
	blush: ['Soft blush', (g, a, b) => each(g, () => soft(g, 1.16, 0.4, 0.62, 0.25, b, 0.62))],
	blushnose: ['Blush across nose', (g, a, b) => soft(g, 0, 0.42, 1.75, 0.21, b, 0.6)],
	blushlines: [
		'Blush lines',
		(g, a, b) =>
			each(g, () => {
				soft(g, 1.16, 0.4, 0.56, 0.22, b, 0.4);
				for (let i = 0; i < 3; i++)
					brush(
						g,
						[
							[1.02 + i * 0.17, 0.5],
							[1.09 + i * 0.17, 0.33],
						],
						0.06,
						b,
					);
			}),
	],
	cheekdots: [
		'Round cheeks',
		(g, a, b) => {
			g.fillStyle = b;
			g.globalAlpha *= 0.85;
			each(g, () => dot(g, 1.22, 0.44, 0.22, 0.11));
		},
	],
	mole: [
		'Mole under eye',
		(g, a) => {
			g.fillStyle = a;
			dot(g, 1.18, 0.34, 0.045, 0.022);
		},
	],
	molelip: [
		'Mole by lip',
		(g, a) => {
			g.fillStyle = a;
			dot(g, -0.52, 0.74, 0.042, 0.02);
		},
	],
	bags: ['Tired eyes', (g, a) => each(g, () => soft(g, 1.0, 0.25, 0.52, 0.12, a, 0.55))],
	scareye: [
		'Scar over eye',
		(g, a, b) => {
			const p = [
				[0.9, -0.55],
				[1.0, -0.12],
				[1.02, 0.2],
				[0.94, 0.52],
			];
			brush(g, p, 0.115, b);
			brush(g, p, 0.04, a);
		},
	],
	scarcheek: [
		'Scar on cheek',
		(g, a, b) => {
			brush(
				g,
				[
					[0.72, 0.62],
					[1.1, 0.46],
					[1.5, 0.4],
				],
				0.095,
				b,
			);
			for (let i = 0; i < 3; i++)
				brush(
					g,
					[
						[0.9 + i * 0.2, 0.47 - 0.03 * i],
						[0.96 + i * 0.2, 0.63 - 0.03 * i],
					],
					0.05,
					a,
				);
		},
	],
	scarnose: [
		'Scar over nose',
		(g, a, b) => {
			brush(
				g,
				[
					[-0.62, 0.3],
					[0, 0.24],
					[0.62, 0.32],
				],
				0.105,
				b,
			);
			brush(
				g,
				[
					[-0.55, 0.3],
					[0, 0.245],
					[0.55, 0.32],
				],
				0.036,
				a,
			);
		},
	],
	scarx: [
		'Cross scar',
		(g, a, b) => {
			brush(
				g,
				[
					[0.88, 0.33],
					[1.4, 0.6],
				],
				0.085,
				b,
			);
			brush(
				g,
				[
					[1.4, 0.31],
					[0.92, 0.62],
				],
				0.085,
				b,
			);
		},
	],
	bandaid: ['Plaster on nose', (g, a, b) => plaster(g, 0.02, 0.33, -0.05, 0.44, 0.15, b)],
	bandaidcheek: ['Plaster on cheek', (g, a, b) => plaster(g, 1.18, 0.48, -0.5, 0.34, 0.13, b)],
	stitches: [
		'Stitched mouth',
		(g, a) =>
			each(g, () => {
				brush(
					g,
					[
						[0.42, 0.665],
						[0.9, 0.6],
						[1.36, 0.46],
					],
					0.05,
					a,
				);
				for (let i = 0; i < 5; i++) {
					const t = i / 4;
					const x = lerp(0.52, 1.26, t);
					const y = lerp(0.655, 0.495, t);
					brush(
						g,
						[
							[x - 0.03, y - 0.055],
							[x + 0.03, y + 0.055],
						],
						0.042,
						a,
					);
				}
			}),
	],
	stitcheye: [
		'Stitches',
		(g, a) => {
			brush(
				g,
				[
					[-1.35, 0.16],
					[-1.0, 0.3],
					[-0.55, 0.28],
					[-0.2, 0.42],
				],
				0.05,
				a,
			);
			for (let i = 0; i < 6; i++) {
				const t = i / 5;
				const x = lerp(-1.28, -0.28, t);
				const y = 0.2 + 0.16 * t + 0.05 * sin(t * PI);
				brush(
					g,
					[
						[x + 0.02, y - 0.06],
						[x - 0.02, y + 0.06],
					],
					0.042,
					a,
				);
			}
		},
	],
	whiskers: [
		'Whiskers',
		(g, a) =>
			each(g, () =>
				[
					[0.42, 0.3],
					[0.5, 0.46],
					[0.58, 0.62],
				].forEach(([y, y2]) =>
					brush(
						g,
						[
							[0.86, y],
							[1.26, (y + y2) / 2 - 0.03],
							[1.68, y2 - 0.16],
						],
						0.058,
						a,
					),
				),
			),
	],
	stripes: [
		'Tiger stripes',
		(g, a) => {
			each(g, () =>
				[
					[0.24, 0.32],
					[0.44, 0.5],
					[0.66, 0.66],
				].forEach(([y, y2], i) =>
					brush(
						g,
						[
							[2.15, y - 0.06],
							[1.72, y + 0.01],
							[1.24 + i * 0.06, y2],
						],
						0.15,
						a,
					),
				),
			);
			[-0.34, 0, 0.34].forEach(x =>
				brush(
					g,
					[
						[x * 1.15, -1.25],
						[x, -1.0],
						[x * 0.7, -0.62 - abs(x) * 0.3],
					],
					0.14,
					a,
				),
			);
		},
	],
	raccoon: [
		'Raccoon mask',
		(g, a, b) =>
			each(g, () => {
				g.fillStyle = b;
				path(
					g,
					[
						[0.1, -0.44],
						[0.62, -0.6],
						[1.26, -0.54],
						[1.62, -0.34],
						[1.7, -0.1],
						[1.4, -0.22],
						[0.8, -0.32],
						[0.2, -0.24],
					],
					1,
				);
				g.fill();
				g.fillStyle = a;
				path(
					g,
					[
						[0.22, -0.1],
						[0.52, -0.34],
						[1.1, -0.42],
						[1.54, -0.26],
						[1.72, 0.02],
						[1.7, 0.26],
						[1.46, 0.38],
						[1.06, 0.38],
						[0.56, 0.28],
						[0.26, 0.1],
					],
					1,
				);
				g.fill();
			}),
	],
	half: [
		'Half in shadow',
		(g, a) => {
			g.fillStyle = a;
			g.beginPath();
			g.moveTo(-3, -2);
			g.lineTo(-0.1, -2);
			g.bezierCurveTo(0.22, -0.9, -0.3, -0.3, 0.06, 0.32);
			g.bezierCurveTo(0.24, 0.7, -0.12, 0.9, 0, 1.6);
			g.lineTo(-3, 1.6);
			g.fill();
		},
	],
	halfother: [
		'Other half in shadow',
		(g, a) => {
			g.scale(-1, 1);
			MARKS.half[1](g, a);
		},
	],
	bandmask: [
		'Painted eye band',
		(g, a) => {
			g.fillStyle = a;
			g.fillRect(-3, -0.24, 6, 0.52);
		},
	],
	muzzle: [
		'Pale muzzle',
		(g, a, b) => {
			g.fillStyle = b;
			path(
				g,
				[
					[0, 0.1],
					[0.34, 0.26],
					[0.86, 0.48],
					[1.02, 0.84],
					[0.62, 1.25],
					[0, 1.4],
					[-0.62, 1.25],
					[-1.02, 0.84],
					[-0.86, 0.48],
					[-0.34, 0.26],
				],
				1,
			);
			g.fill();
		},
	],
	petnose: [
		'Animal nose',
		(g, a) => {
			g.fillStyle = a;
			path(
				g,
				[
					[-0.25, 0.36],
					[0, 0.33],
					[0.25, 0.36],
					[0.16, 0.46],
					[0, 0.51],
					[-0.16, 0.46],
				],
				1,
			);
			g.fill();
			g.fillStyle = '#ffffff40';
			dot(g, -0.07, 0.385, 0.06, 0.014);
		},
	],
	liner: [
		'Winged liner',
		(g, a) =>
			each(g, () =>
				brush(
					g,
					[
						[1.32, 0.04],
						[1.62, -0.02],
						[1.95, -0.2],
					],
					0.11,
					a,
				),
			),
	],
	shadow: ['Eye shadow', (g, a, b) => each(g, () => soft(g, 1.08, -0.16, 0.74, 0.27, b, 0.8))],
	undereye: ['Colour under eyes', (g, a, b) => each(g, () => soft(g, 1.02, 0.24, 0.56, 0.12, b, 0.85))],
	redeye: [
		'Corner paint',
		(g, a, b) =>
			each(g, () => {
				g.fillStyle = b;
				poly(g, [
					[1.42, 0.02],
					[2.05, -0.2],
					[1.96, 0.06],
					[1.46, 0.13],
				]);
			}),
	],
	teartrack: [
		'Tear tracks',
		(g, a, b) =>
			each(g, () =>
				brush(
					g,
					[
						[1.0, 0.22],
						[1.04, 0.5],
						[0.98, 0.95],
					],
					0.13,
					b,
				),
			),
	],
	teardrop: [
		'Painted tear',
		(g, a, b) => {
			g.fillStyle = b;
			g.beginPath();
			g.moveTo(1.06, 0.24);
			g.bezierCurveTo(1.24, 0.44, 1.18, 0.54, 1.06, 0.54);
			g.bezierCurveTo(0.94, 0.54, 0.88, 0.44, 1.06, 0.24);
			g.fill();
		},
	],
	warpaint: [
		'War paint',
		(g, a, b) =>
			each(g, () => {
				g.fillStyle = b;
				g.fillRect(0.68, 0.32, 0.92, 0.075);
				g.fillRect(0.74, 0.45, 0.8, 0.075);
			}),
	],
	warline: [
		'Chin line',
		(g, a, b) => {
			g.fillStyle = b;
			poly(g, [
				[-0.07, 0.76],
				[0.07, 0.76],
				[0.045, 1.3],
				[-0.045, 1.3],
			]);
			each(g, () =>
				poly(g, [
					[0.62, 0.3],
					[0.8, 0.3],
					[0.74, 0.86],
				]),
			);
		},
	],
	claws: [
		'Claw marks',
		(g, a, b) =>
			[-0.2, 0, 0.2].forEach(x =>
				brush(
					g,
					[
						[1.45 + x, 0.1],
						[1.18 + x, 0.42],
						[1.02 + x, 0.78],
					],
					0.08,
					b,
				),
			),
	],
	hearts: [
		'Hearts',
		(g, a, b) => {
			g.fillStyle = b;
			each(g, () => {
				g.save();
				g.translate(1.24, 0.42);
				g.scale(1, 0.47);
				heart(g, 0, 0, 0.17);
				g.restore();
			});
		},
	],
	stars: [
		'Stars',
		(g, a, b) => {
			g.fillStyle = b;
			[
				[1.1, 0.34, 0.15],
				[1.44, 0.46, 0.1],
				[1.14, 0.56, 0.07],
				[-1.16, 0.36, 0.13],
				[-1.42, 0.52, 0.09],
			].forEach(([x, y, r]) => {
				g.save();
				g.translate(x, y);
				g.scale(1, 0.47);
				star(g, 0, 0, r);
				g.restore();
			});
		},
	],
	diamonds: [
		'Diamonds',
		(g, a, b) => {
			g.fillStyle = b;
			each(g, () =>
				poly(g, [
					[1.0, 0.26],
					[1.1, 0.37],
					[1.0, 0.5],
					[0.9, 0.37],
				]),
			);
			poly(g, [
				[0, -0.86],
				[0.1, -0.74],
				[0, -0.6],
				[-0.1, -0.74],
			]);
		},
	],
	moon: [
		'Moon on forehead',
		(g, a, b) => {
			g.save();
			g.translate(0, -0.74);
			g.scale(1, 0.47);
			g.fillStyle = b;
			g.beginPath();
			g.arc(0, 0, 0.24, 0.5, 5.2);
			g.arc(0.12, -0.05, 0.19, 4.9, 0.75, true);
			g.fill();
			g.restore();
		},
	],
	gem: [
		'Forehead gem',
		(g, a, b) => {
			g.save();
			g.translate(0, -0.66);
			g.scale(1, 0.47);
			g.fillStyle = b;
			poly(g, [
				[0, -0.26],
				[0.15, 0],
				[0, 0.26],
				[-0.15, 0],
			]);
			g.fillStyle = '#ffffff99';
			poly(g, [
				[0, -0.26],
				[0, 0],
				[-0.15, 0],
			]);
			g.restore();
		},
	],
	circuit: [
		'Circuit lines',
		(g, a, b) => {
			g.strokeStyle = b;
			g.fillStyle = b;
			g.lineWidth = 0.04;
			g.lineJoin = 'round';
			const L = p => {
				g.beginPath();
				p.forEach(q => g.lineTo(...q));
				g.stroke();
				dot(g, ...p[p.length - 1], 0.06, 0.029);
			};
			L([
				[2.1, 0.2],
				[1.62, 0.2],
				[1.42, 0.34],
				[1.05, 0.34],
			]);
			L([
				[2.0, 0.44],
				[1.56, 0.44],
				[1.4, 0.56],
			]);
			L([
				[-1.02, 0.28],
				[-1.02, 0.55],
				[-1.3, 0.72],
			]);
		},
	],
	cracks: [
		'Porcelain cracks',
		(g, a) => {
			g.strokeStyle = a;
			g.lineWidth = 0.028;
			const L = p => {
				g.beginPath();
				p.forEach(q => g.lineTo(...q));
				g.stroke();
			};
			L([
				[-1.9, -0.55],
				[-1.5, -0.36],
				[-1.42, -0.1],
				[-1.12, 0.2],
				[-1.18, 0.42],
				[-0.86, 0.62],
			]);
			L([
				[-1.42, -0.1],
				[-1.66, 0.1],
				[-1.6, 0.3],
			]);
			L([
				[-1.12, 0.2],
				[-0.84, 0.28],
				[-0.7, 0.22],
			]);
		},
	],
	scales: [
		'Scales',
		(g, a, b) => {
			g.strokeStyle = b;
			g.lineWidth = 0.036;
			each(g, () => {
				for (let r = 0; r < 4; r++)
					for (let i = 0; i < 4 - (r % 2); i++) {
						g.beginPath();
						g.ellipse(1.42 + i * 0.2 + (r % 2) * 0.1, 0.08 + r * 0.095, 0.1, 0.055, 0, 0, PI);
						g.stroke();
					}
			});
		},
	],
	swirl: [
		'Cheek swirls',
		(g, a, b) => {
			g.strokeStyle = b;
			g.lineWidth = 0.048;
			each(g, () => {
				g.beginPath();
				for (let i = 0; i <= 40; i++) {
					const t = i / 40;
					const q = t * TAU * 1.9;
					g.lineTo(1.26 + cos(q) * 0.24 * t, 0.44 + sin(q) * 0.115 * t);
				}
				g.stroke();
			});
		},
	],
	clown: [
		'Jester',
		(g, a, b) => {
			each(g, () => {
				g.fillStyle = a;
				poly(g, [
					[0.9, -0.3],
					[1.1, -0.3],
					[1.0, -0.82],
				]);
				poly(g, [
					[0.9, 0.28],
					[1.1, 0.28],
					[1.0, 0.68],
				]);
			});
			g.fillStyle = b;
			dot(g, 0, 0.4, 0.17, 0.08);
		},
	],
	barcode: [
		'Barcode',
		(g, a) => {
			g.fillStyle = a;
			for (let i = 0; i < 9; i++) g.fillRect(1.02 + i * 0.062, 0.36, i % 3 ? 0.022 : 0.04, 0.13);
		},
	],
};
const lips = (g, o) => {
	g.save();
	g.globalAlpha = o.a ?? 0.7;
	g.fillStyle = o.c || '#e0567a';
	path(
		g,
		[
			[-0.42, 0.665],
			[-0.2, 0.628],
			[-0.05, 0.64],
			[0, 0.648],
			[0.05, 0.64],
			[0.2, 0.628],
			[0.42, 0.665],
			[0.2, 0.716],
			[0, 0.728],
			[-0.2, 0.716],
		],
		1,
	);
	g.fill();
	g.restore();
};

export function markings(m, E, paint = m?.paint) {
	if ((!m && !paint?.length) || !(m?.on?.length || m?.lips || m?.under || paint?.length)) return null;
	m ||= {};
	const ey = E.eye[1];
	const top = ey + BOX.up;
	const h = top - (E.chin - BOX.dn);
	const draw = () => {
		const c = take(S);
		const g = c.getContext('2d');
		g.setTransform((E.eye[0] / BOX.w) * S, 0, 0, ((ey - E.chin) / h) * S, S / 2, (BOX.up / h) * S);
		if (m.under) {
			g.save();
			m.under(g, E);
			g.restore();
		} // drawn features go under markings and paint
		for (const id of m.on || []) {
			const k = MARKS[id];
			if (!k) continue;
			const [a, b] = m.each?.[id] || m.c || ['#5a2e2a', '#ff7f86'];
			g.save();
			g.globalAlpha = m.a ?? 1;
			k[1](g, a, b || a);
			g.restore();
		}
		if (m.lips) lips(g, m.lips);
		g.setTransform(1, 0, 0, 1, 0, 0);
		if (paint?.length) {
			const l = take(S);
			inkTo(l.getContext('2d'), paint, S);
			g.drawImage(l, 0, 0);
			give(l);
		}
		return c;
	};
	const t = lend(draw, t => {
		t.colorSpace = THREE.NoColorSpace;
		t.premultiplyAlpha = true;
		t.anisotropy = 8;
	});
	return {
		tex: t,
		dec: [0, top - h / 2, BOX.w, h],
		get canvas() {
			return t.image;
		},
	};
}

export const FACEDEC = ` { vec2 mu = (R.xy - uDec.xy) / uDec.zw + .5; if (mu.x > 0. && mu.x < 1. && mu.y > 0. && mu.y < 1.) { vec4 d = texture2D(tDecal, mu) * smoothstep(-.120, -.114, R.z - uEye.z); c = toL(toS(c) * (1. - d.a) + d.rgb); } }`;

// eyes
export const PUPILS = [
	['round', 'Round'],
	['slit', 'Slit'],
	['ring', 'Ring'],
	['cross', 'Cross'],
	['star', 'Star'],
	['heart', 'Heart'],
	['square', 'Square'],
	['diamond', 'Diamond'],
	['goat', 'Goat'],
	['small', 'Pinpoint'],
	['oval', 'Upright'],
	['none', 'None'],
];
export const EYESTYLES = [
	['clear', 'Clear'],
	['flat', 'Flat'],
	['deep', 'Deep'],
	['ringed', 'Ringed'],
	['burst', 'Burst'],
	['split', 'Two-tone'],
	['swirl', 'Swirl'],
	['gem', 'Layered'],
	['blank', 'Blank'],
];
export const SHINES = [
	['two', 'Two dots'],
	['big', 'One big'],
	['slant', 'Slanted'],
	['star', 'Star'],
	['heart', 'Heart'],
	['bar', 'Bar'],
	['none', 'None'],
];
// o: { c: [rim, main, glow], c2 for the other eye, pupil, pupilc, style, shine, shinec }
function drawIris(o) {
	// two canvases: the iris, and the light on it
	const cv = take(1024, 512);
	const g = cv.getContext('2d');
	const cs = take(1024, 512);
	const gs = cs.getContext('2d');
	for (const s of [0, 1]) {
		const C = (s && o.c2) || o.c || ['#2a0d1a', '#e0452e', '#ffc46a'];
		const st = o.style || 'clear';
		const x = 256 + s * 512;
		const y = 256;
		const rx = 118;
		const ry = 130;
		const E = (kx, ky = kx, dx = 0, dy = 0) => {
			g.beginPath();
			g.ellipse(x + dx, y + dy, rx * kx, ry * ky, 0, 0, TAU);
		};
		g.save();
		E(1);
		g.clip();
		if (st === 'gem') {
			const low = o.low || C[2];
			const cap = o.top || C[0];
			const G = g.createLinearGradient(0, y - ry, 0, y + ry);
			G.addColorStop(0, cap);
			G.addColorStop(0.26, cap);
			G.addColorStop(0.46, C[1]);
			G.addColorStop(0.66, C[1]);
			G.addColorStop(0.88, C[2]);
			G.addColorStop(1, low);
			g.fillStyle = G;
			g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
			for (let i = 0; i < 15; i++) {
				const a = PI * (0.06 + (0.88 * i) / 14);
				const w = 0.075;
				const r0 = 0.5 + ((i * 7) % 5) * 0.055;
				g.globalAlpha = i % 2 ? 0.55 : 0.32;
				g.fillStyle = i % 3 ? C[2] : low;
				g.beginPath();
				g.moveTo(x + cos(a - w) * rx * 0.97, y + sin(a - w) * ry * 0.97);
				g.lineTo(x + cos(a) * rx * r0, y + sin(a) * ry * r0);
				g.lineTo(x + cos(a + w) * rx * 0.97, y + sin(a + w) * ry * 0.97);
				g.closePath();
				g.fill();
			} // short rays rise from the lower rim
			g.globalAlpha = 0.75;
			g.fillStyle = low;
			g.beginPath();
			g.ellipse(x, y, rx * 0.93, ry * 0.93, 0, 0, TAU);
			g.ellipse(x, y - ry * 0.2, rx * 1.02, ry * 0.94, 0, 0, TAU, true);
			g.save();
			g.clip('evenodd');
			g.fillRect(x - rx, y + ry * 0.2, rx * 2, ry);
			g.restore(); // a lit crescent
			g.globalAlpha = 0.3;
			g.fillStyle = C[2];
			E(0.5, 0.6);
			g.fill();
			g.globalAlpha = 0.55;
			g.fillStyle = cap;
			g.beginPath();
			g.moveTo(x - rx, y - ry);
			g.lineTo(x + rx, y - ry);
			g.lineTo(x + rx, y - ry * 0.2);
			g.quadraticCurveTo(x, y - ry * 0.5, x - rx, y - ry * 0.2);
			g.closePath();
			g.fill();
			g.globalAlpha = 1;
			g.fillStyle = C[0];
			g.beginPath();
			g.ellipse(x, y, rx * 1.02, ry * 1.02, 0, 0, TAU);
			g.ellipse(x, y + ry * 0.022, rx * 0.9, ry * 0.925, 0, 0, TAU, true);
			g.fill();
			g.globalAlpha = 0.8;
			g.lineWidth = 5;
			g.strokeStyle = C[2];
			g.beginPath();
			g.ellipse(x, y + ry * 0.01, rx * 0.86, ry * 0.885, 0, PI * 0.1, PI * 0.9);
			g.stroke();
			g.globalAlpha = 1;
		} else {
			const L = g.createLinearGradient(0, y - ry, 0, y + ry);
			const stops = {
				flat: [
					[0, 1],
					[1, 1],
				],
				blank: [
					[0, 1],
					[1, 1],
				],
				split: [
					[0, 1],
					[0.52, 1],
					[0.525, 2],
					[1, 2],
				],
				deep: [
					[0, 0],
					[0.55, 0],
					[1, 1],
				],
			}[st] || [
				[0, 0],
				[0.38, 1],
				[0.75, 1],
				[1, 2],
			];
			const top = o.top || C[0];
			for (const [t, k] of stops) L.addColorStop(t, k ? C[k] : top);
			g.fillStyle = L;
			g.fillRect(x - rx, y - ry, rx * 2, ry * 2);

			if (st === 'clear' || st === 'burst') {
				const n = st === 'burst' ? 16 : 11;
				const w = st === 'burst' ? 0.085 : 0.11;
				const r0 = 0.4;
				const r1 = st === 'burst' ? 0.9 : 0.8;
				for (let i = 0; i < n; i++) {
					const a = PI * (st === 'burst' ? (2 * i) / n : 0.08 + (0.84 * i) / (n - 1));
					const l = r1 - ((i * 5) % 3) * 0.06;
					g.fillStyle = C[2] + (st === 'burst' ? '99' : i % 2 ? '5c' : '40');
					g.beginPath();
					g.moveTo(x + cos(a - w * 0.35) * rx * r0, y + sin(a - w * 0.35) * ry * r0);
					g.lineTo(x + cos(a - w) * rx * l, y + sin(a - w) * ry * l);
					g.quadraticCurveTo(
						x + cos(a) * rx * (l + 0.06),
						y + sin(a) * ry * (l + 0.06),
						x + cos(a + w) * rx * l,
						y + sin(a + w) * ry * l,
					);
					g.lineTo(x + cos(a + w * 0.35) * rx * r0, y + sin(a + w * 0.35) * ry * r0);
					g.closePath();
					g.fill();
				}
			}
			if (st === 'ringed') {
				g.lineWidth = 13;
				g.strokeStyle = C[2];
				E(0.66);
				g.stroke();
				g.strokeStyle = C[0] + 'aa';
				E(0.8);
				g.stroke();
			}
			if (st === 'swirl') {
				g.lineWidth = 15;
				g.strokeStyle = C[2];
				g.beginPath();
				for (let i = 0; i <= 90; i++) {
					const t = i / 90;
					const a = t * TAU * 2.6;
					g.lineTo(x + cos(a) * rx * t, y + sin(a) * ry * t);
				}
				g.stroke();
			}
			if (!/flat|blank|split/.test(st)) {
				const q = g.createRadialGradient(x, y + ry * 0.7, 4, x, y + ry * 0.58, rx * 0.92);
				const k = st === 'deep' ? 'aa' : '';
				q.addColorStop(0, C[2] + k);
				q.addColorStop(0.5, C[2] + (st === 'deep' ? '44' : '8c'));
				q.addColorStop(1, C[2] + '00');
				g.fillStyle = q;
				g.fillRect(x - rx, y, rx * 2, ry);
			}
			if (st !== 'blank' && st !== 'flat') {
				const cap = o.top || C[0];
				g.fillStyle = cap;
				g.globalAlpha = 0.5;
				g.beginPath();
				g.moveTo(x - rx * 1.1, y - ry * 1.1);
				g.lineTo(x + rx * 1.1, y - ry * 1.1);
				g.lineTo(x + rx * 1.1, y - ry * 0.12);
				g.quadraticCurveTo(x, y - ry * 0.62, x - rx * 1.1, y - ry * 0.12);
				g.closePath();
				g.fill();
				const q = g.createLinearGradient(0, y - ry, 0, y - ry * 0.05);
				q.addColorStop(0, cap);
				q.addColorStop(1, cap + '00');
				g.globalAlpha = 0.75;
				g.fillStyle = q;
				g.fillRect(x - rx, y - ry, rx * 2, ry);
				g.globalAlpha = 1;
			}

			if (o.dkt) {
				const q = g.createLinearGradient(0, y - ry, 0, y + ry * 0.3);
				const k = Math.abs(o.dkt);
				const h = o.dkt > 0 ? '#0b0710' : C[1];
				q.addColorStop(0, h);
				q.addColorStop(0.45, h + 'aa');
				q.addColorStop(1, h + '00');
				g.globalAlpha = 0.85 * k;
				g.fillStyle = q;
				g.fillRect(x - rx, y - ry, rx * 2, ry * 1.4);
				g.globalAlpha = 1;
			}
			if (o.lgb) {
				const q = g.createLinearGradient(0, y - ry * 0.1, 0, y + ry);
				const k = Math.abs(o.lgb);
				const h = o.lgb > 0 ? C[2] : C[0];
				q.addColorStop(0, h + '00');
				q.addColorStop(0.6, h + 'b0');
				q.addColorStop(1, h);
				g.globalAlpha = 0.9 * k;
				g.fillStyle = q;
				g.fillRect(x - rx, y - ry * 0.1, rx * 2, ry * 1.2);
				g.globalAlpha = 1;
			}
			// the rim is heavy above and thin below
			if (st !== 'blank') {
				g.fillStyle = C[0];
				g.beginPath();
				g.ellipse(x, y, rx * 1.02, ry * 1.02, 0, 0, TAU);
				g.ellipse(x, y + ry * 0.055, rx * 0.865, ry * 0.885, 0, 0, TAU, true);
				g.fill();
			}
			if (o.ege > 0)
				for (const [w, a] of [
					[30, 0.22],
					[18, 0.38],
					[8, 0.85],
				]) {
					g.globalAlpha = a * o.ege;
					g.lineWidth = w;
					g.lineCap = 'round';
					g.strokeStyle = C[2];
					g.beginPath();
					g.ellipse(x, y + ry * 0.02, rx * 0.8, ry * 0.82, 0, PI * 0.16, PI * 0.84);
					g.stroke();
					g.globalAlpha = 1;
				}
		}
		const pw = 1.9 ** (o.pupw || 0);
		const ph = 1.7 ** (o.puph || 0);
		const p = o.pupil || 'round';
		const T = f => {
			g.save();
			g.translate(x, y - 2);
			f();
			g.restore();
		};
		if (/round|small|slit|ring/.test(p) && st !== 'blank' && st !== 'gem') {
			const q = g.createRadialGradient(x, y - 4, 10, x, y - 4, rx * 0.62);
			q.addColorStop(0, C[0] + 'cc');
			q.addColorStop(1, C[0] + '00');
			g.fillStyle = q;
			g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
		}
		g.fillStyle = g.strokeStyle = o.pupilc || '#12060c';
		if (p === 'slit') {
			E(0.14 * pw, Math.min(0.86, 0.54 * ph));
			g.fill();
		}
		if (p === 'cross') {
			g.fillRect(x - 12, y - 58, 24, 116);
			g.fillRect(x - 52, y - 12, 104, 24);
		}
		if (p === 'ring') {
			g.lineWidth = 16;
			E(0.4);
			g.stroke();
			E(0.12);
			g.fill();
		}
		if (p === 'star') T(() => star(g, 0, 4, 62, 0.46));
		if (p === 'heart') T(() => heart(g, 0, 2, 48));
		if (p === 'square')
			T(() => {
				g.beginPath();
				g.roundRect(-36, -40, 72, 78, 10);
				g.fill();
			});
		if (p === 'diamond')
			T(() =>
				poly(g, [
					[0, -66],
					[40, 0],
					[0, 66],
					[-40, 0],
				]),
			);
		if (p === 'oval') {
			E(Math.min(0.6, 0.21 * pw), Math.min(0.8, 0.38 * ph), 0, -4);
			g.fill();
			g.lineWidth = 5;
			g.strokeStyle = C[2];
			g.globalAlpha = 0.6;
			g.stroke();
			g.globalAlpha = 1;
		}
		if (p === 'goat')
			T(() => {
				g.beginPath();
				g.roundRect(-62, -20, 124, 40, 16);
				g.fill();
			});
		if (p === 'small') {
			E(0.17 * pw, 0.17 * ph);
			g.fill();
		}
		if (p === 'round') {
			E(Math.min(0.72, 0.37 * pw), Math.min(0.8, 0.43 * ph), 0, -4);
			g.fill();
		}
		g.restore();
		const sh = o.shine || (st === 'blank' ? 'none' : 'two');
		const z = 1.35 * (1 + (o.shsize || 0) * 0.5);
		const dx = (o.shx || 0) * 40;
		const dy = (o.shy || 0) * 40;
		const two = o.sh2 !== 0;
		{
			const g = gs;
			const at = (X, Y, f) => {
				g.save();
				g.translate(x + X, y + Y);
				f();
				g.restore();
			};
			const oval = (a, b) => {
				g.beginPath();
				g.ellipse(0, 0, a, b, 0, 0, TAU);
				g.fill();
			};
			if (sh !== 'none') {
				g.globalAlpha = 0.34;
				g.fillStyle = C[2];
				at(30, 74, () => {
					g.rotate(-0.42);
					oval(40, 13);
				});
				g.globalAlpha = 1;
			}
			g.fillStyle = o.shinec || '#ffffff';
			if (sh === 'two' || sh === 'big')
				at((st === 'gem' ? -46 : -40) + dx, (st === 'gem' ? -20 : -52) + dy, () => {
					if (st === 'gem') g.scale(0.86, 0.74);
					g.rotate(-0.35);
					sh === 'big' ? oval(36 * z, 46 * z) : oval(27 * z, 36 * z);
				});
			if (sh === 'slant')
				at(-34 + dx, -48 + dy, () => {
					g.rotate(0.72);
					oval(17 * z, 44 * z);
				});
			if (two && (sh === 'two' || sh === 'slant')) at(42, 62, () => oval(13 * z, 17 * z));
			if (sh === 'star') {
				at(-34 + dx, -44 + dy, () => star(g, 0, 0, 46 * z, 0.3, 4));
				if (two) at(40, 60, () => star(g, 0, 0, 20 * z, 0.3, 4));
			}
			if (sh === 'heart') at(-34 + dx, -46 + dy, () => heart(g, 0, 0, 30 * z));
			if (sh === 'bar')
				at(-30 + dx, -48 + dy, () => {
					g.rotate(-0.18);
					g.beginPath();
					g.roundRect(-44 * z, -15 * z, 88 * z, 30 * z, 10);
					g.fill();
				});
		}
	}
	return [cv, cs];
}
export function iris(o = {}) {
	const set = t => {
		t.flipY = false;
		t.colorSpace = THREE.SRGBColorSpace;
		t.anisotropy = 8;
	};
	const one = k => () => {
		const l = drawIris(o);
		give(l[1 - k]);
		return l[k];
	};
	const t = lend(one(0), set, 1);
	const u = lend(one(1), set, 1);
	t.userData.shine = u;
	t.addEventListener('dispose', () => u.dispose());
	return t;
}
// The same picture for a button: drawn, copied, and nothing kept
export function irisPic(o, g, ...at) {
	const [a, b] = drawIris(o);
	g.drawImage(a, ...at);
	g.drawImage(b, ...at);
	give(a);
	give(b);
}

// on the head

const DOME = { x: 0.121, y: 0.131, z: 0.131 };
const brimY = (f, k) => th => lerp(k, f, 0.5 + 0.5 * cos(th));
function dome(b, F, o = {}) {
	const r = { ...DOME, ...o.r };
	const y0 = o.y0 || brimY(0.022, -0.04);
	const c = F.c;
	b.grid(
		(u, v) => {
			const th = TAU * u;
			const s = Math.asin(clamp(y0(th) / r.y, -1, 1));
			const a = lerp(s, PI / 2, v);
			const k = o.f ? o.f(th, v) : 1;
			const y = sin(a) * r.y;
			return [
				c[0] + sin(th) * cos(a) * r.x * k,
				c[1] + (y > 0 ? y * (o.up || 1) : y),
				c[2] + cos(th) * cos(a) * r.z * k - 0.006,
			];
		},
		o.nu || 56,
		o.nv || 18,
		{ raw: 1, soft: 1, col: o.col || R(0) },
	);
}
const rim = (th, F, yb, r, k = 1) => {
	const a = Math.asin(clamp(yb / r.y, -1, 1));
	return [F.c[0] + sin(th) * cos(a) * r.x * k, F.c[1] + yb, F.c[2] + cos(th) * cos(a) * r.z * k - 0.006];
};
const band = (b, F, y0, h, t, col, o = {}) => {
	const r = { ...DOME, ...o.r };
	b.grid(
		(u, v) => {
			const th = TAU * u;
			const q = TAU * v;
			const p = rim(th, F, y0(th) + (o.lift ?? h * 0.5) + h * 0.5 * sin(q), r, 1);
			const rr =
				1 +
				(t * (0.5 + 0.5 * cos(q)) + (o.rib ? 0.0016 * (Math.round(u * 128) % 2) : 0)) /
					hypot(p[0] - F.c[0], p[2] - F.c[2]);
			return [F.c[0] + (p[0] - F.c[0]) * rr, p[1], F.c[2] + (p[2] - F.c[2]) * rr];
		},
		o.rib ? 128 : 64,
		10,
		{ raw: 1, soft: 1, col: typeof col === 'function' ? col : R(col) },
	);
};
const visor = (b, F, y0, o = {}) => {
	const r = { ...DOME, ...o.r };
	const A = o.a ?? 0.98;
	const L = o.len ?? 0.075;
	b.shell(
		(u, v) => {
			const th = lerp(-A, A, u) + (o.turn || 0);
			const t = (u - 0.5) * 2;
			const e = sqrt(max(0, 1 - t * t));
			const p = rim(th, F, y0(th) + 0.006, r, 1);
			const d = hypot(p[0] - F.c[0], p[2] - F.c[2]);
			const q = L * v * e ** 0.55;
			return [
				F.c[0] + (p[0] - F.c[0]) * (1 + (q / d) * 0.4),
				p[1] - (o.drop ?? 0.018) * v ** 1.4 - (o.bend ?? 0.02) * t * t * v,
				F.c[2] + (p[2] - F.c[2]) * (1 + (q / d) * 1.12),
			];
		},
		24,
		8,
		0.0036,
		{ raw: 1, soft: 1, col: (u, v, x, y, z, back) => R(back ? (o.col ?? 1) : (o.under ?? 3)) },
	);
};
// How big hats should be on this hair (or bare skull): [sideways, upwards], 1 = as modelled
export function hatFit(list, F) {
	const hair = (list || []).filter(p => p.kind === 'hair' && p.n > 30);
	const src = hair.length ? hair : (list || []).filter(p => p.key === 'body' && /_SKIN/.test(p.name));
	const A = [];
	const Y = [];
	for (const p of src) {
		const P = p.rest || p.pos;
		for (let i = 0; i < p.n; i++) {
			const x = P[i * 3];
			const y = P[i * 3 + 1] - F.c[1];
			const z = P[i * 3 + 2] - F.c[2] + 0.006;
			if (y > 0.005 && y < 0.07) A.push(hypot(x / DOME.x, z / DOME.z) / sqrt(1 - (y / DOME.y) ** 2 * 0.8));
			if (y > 0.04 && hypot(x, z) < 0.055) Y.push(y / DOME.y);
		}
	}
	if (A.length < 20) return [1, 1];
	const at = (a, q) => a.sort((m, n) => m - n)[min(a.length - 1, Math.floor(a.length * q))];
	return [clamp(at(A, 0.9) + 0.035, 0.8, 1), clamp((Y.length ? at(Y, 0.97) : 1) + 0.02, 0.82, 1.04)];
}
const press = (y0, r = DOME, k = 0.955) => ({ y0, r: { ...DOME, ...r }, k });
const ARCH = (arch, w, slip) => ({
	press: { y0: () => 0.034, r: { x: 0.1205, y: 0.3, z: 0.1305 }, k: 0.98, dip: { arch, w, slip } },
});
// Cloth hats are matte; knits get soft ribs
const SOFT = rib => ({
	key: rib ? 'knit' : 'soft',
	design: REGIONS({ gl: [0, 0, 0.4, 0], me: [0, 1], em: [1, 0], rib: rib ? [8.2, 10.2, 0.16] : [0, 0, 0] }),
});
const LENS = {
	alpha: 'BLEND',
	key: 'lens',
	kind: 'cloth',
	shadow: 0,
	headwear: 0,
	ghost: 1,
	design: `{ c = uC[4]; float s = R.x * .8 + R.y, k = band(fract(s * 24.) - .30, .10) + band(fract(s * 24.) - .50, .035); c = mix(c, vec3(1.), k * .75); diffuseColor.a = mix(uDec.x, 1., k * .35); }`,
};
const specs =
	kind =>
	(J, B, o = {}) => {
		const F = frame(B);
		const K = {
			round: [0.0272, 0.0262, 1],
			square: [0.03, 0.0215, 0.55],
			half: [0.0305, 0.019, 0.5],
			cateye: [0.03, 0.022, 0.75],
			shades: [0.0325, 0.0245, 0.6],
			roundshades: [0.0285, 0.027, 1],
		}[kind];
		const w = K[0] * (1 + (o.size || 0) * 0.25);
		const h = K[1] * (1 + (o.size || 0) * 0.25);
		const e = K[2];
		const dark = /shades/.test(kind);
		const th = (dark ? 0.003 : 0.0021) * (1 + (o.fat || 0) * 0.8);
		const z0 = F.ez + 0.0285;
		const y0 = F.ey - 0.004 + (o.y || 0) * 0.012;
		const P = a => {
			const x = w * spow(cos(a), e);
			let y = h * spow(sin(a), e);
			if (kind === 'cateye') y += 0.01 * smooth(0.2, 1, x / w) * smooth(-0.2, 1, y / h);
			return [x, y];
		};
		const side = (b, fn) => both(b, () => b.in(mat([F.ex + 0.002, y0, z0], [0, 0.2, 0]), () => fn(b)));
		const frames = head(
			'glasses',
			b => {
				side(b, b => {
					if (kind === 'half')
						b.tube(
							Array.from({ length: 24 }, (_, i) => {
								const [x, y] = P(lerp(-PI - 0.42, 0.42, i / 23));
								return [x, y, 0];
							}),
							th,
							{ hint: [0, 0, 1], nu: 8, nv: 48, soft: 1, col: R(0) },
						);
					else
						b.grid(
							(u, v) => {
								const a = TAU * u;
								const q = TAU * v;
								const [x, y] = P(a);
								const [x2, y2] = P(a + 0.02);
								const [x1, y1] = P(a - 0.02);
								const dx = x2 - x1;
								const dy = y2 - y1;
								const l = hypot(dx, dy) || 1;
								return [x + (dy / l) * cos(q) * th, y - (dx / l) * cos(q) * th, sin(q) * th];
							},
							44,
							8,
							{ raw: 1, soft: 1, col: R(0) },
						);
				});
				b.tube(
					[
						[-(F.ex - w * 0.86), y0 + h * 0.22, z0 + 0.0052],
						[-0.007, y0 + h * 0.42, z0 + 0.0085],
						[0.007, y0 + h * 0.42, z0 + 0.0085],
						[F.ex - w * 0.86, y0 + h * 0.22, z0 + 0.0052],
					],
					th * 0.95,
					{ hint: [0, 1, 0], nu: 8, nv: 14, soft: 1, col: R(0) },
				);
				both(b, () =>
					b.tube(
						[
							[F.ex + w * 0.99, y0 + h * 0.35, z0 - 0.0065],
							[0.0905, y0 + h * 0.34, z0 - 0.024],
							[0.093, lerp(y0 + h * 0.34, F.ey + F.er, 0.55), F.ez - 0.04],
							[0.0905, F.ey + F.er, F.ez - 0.066],
							[0.0855, F.ey + F.er + 0.0005, F.ez - 0.077],
							[0.074, F.ey + F.er + 0.0005, F.ez - 0.086],
						],
						[th * 1.05, th, th * 0.9, th * 0.9, th * 0.85, th * 0.7],
						{ rb: th * 0.6, hint: [1, 0, 0], nu: 8, nv: 26, soft: 1, col: R(0) },
					),
				);
			},
			{ cast: 0 },
		);
		const lens = head(
			'glasses',
			b =>
				side(b, b =>
					b.grid(
						(u, v) => {
							const [x, y] = P(TAU * u);
							return [x * v * 0.98, y * v * 0.98, 0.003 * (1 - v * v)];
						},
						36,
						6,
						{ raw: 1, soft: 1, col: R(4) },
					),
				),
			{ cast: 0 },
		);
		lens.look = { ...LENS, dec: [dark ? 0.93 : 0.16, 0, 1, 1] };
		return [frames, lens];
	};
const maskShell = (b, F, o) =>
	b.grid(
		(u, v) => {
			const back = v > 0.5;
			const vv = back ? 2 - v * 2 : v * 2;
			const t = lerp(-1, 1, u);
			const th = t * o.a;
			const y = lerp(o.y0(t), o.y1(t), vv);
			return F.skin(
				th,
				y,
				back
					? 0.0035
					: o.off + (o.push?.(th, vv) || 0) + 0.0075 * smooth(0.55, 0.05, vv) * smooth(1.0, 0.3, abs(th)),
			);
		},
		44,
		24,
		{ raw: 1, soft: 1, open: 1, col: R(0) },
	);
const earLoop = (b, F, y) =>
	both(b, () =>
		b.tube(
			[
				F.skin(1.1, y, 0.006),
				[0.099, y + 0.012, F.az - 0.006],
				[0.105, y + 0.034, F.az - 0.036],
				[0.098, y + 0.05, F.az - 0.042],
			],
			0.0016,
			{ nu: 6, nv: 18, soft: 1, col: R(1) },
		),
	);
const B1 = brimY(0.03, -0.034);
const B2 = brimY(0.05, 0.0);
const TALL = { x: 0.1215, y: 0.3, z: 0.1315 };
function bow(b, p, r, k) {
	b.in(mat(p, r, k), () => {
		both(b, () =>
			b.grid(
				(u, v) => {
					const a = TAU * u;
					const w = 0.01 + 0.03 * sin(min(1, v * 1.05) * PI * 0.62) ** 1.1;
					const end = v > 0.97 ? 0.3 : 1;
					return [
						0.006 + 0.062 * v + 0.004 * cos(a * 2) * v,
						w * spow(sin(a), 0.8) * end + 0.006 * v,
						(0.005 + 0.0125 * sin(v * PI)) * spow(cos(a), 0.8) * end + 0.0045 * sin(a * 3 + 1) * v * 0.5,
					];
				},
				28,
				18,
				{ raw: 1, soft: 1, col: R(0) },
			),
		);
		both(b, () =>
			b.shell(
				(u, v) => [
					0.004 + 0.03 * v + (u - 0.5) * (0.012 + 0.016 * v),
					-0.004 - 0.058 * v - 0.01 * abs(u - 0.5) * 2 * smooth(0.8, 1, v),
					-0.004 + 0.006 * sin(v * 4),
				],
				6,
				14,
				0.003,
				{ raw: 1, soft: 1, col: R(1) },
			),
		);
		b.blob([0, 0, 0.003], [0.0115, 0.0135, 0.0105], { nu: 18, nv: 12, soft: 1, e: 0.8, col: R(1) });
	});
}
// n label, slot where it goes, press how a hat holds hair down, replaces for whole heads
const T = (n, slot, make, more) => ({ n, slot, make, ...more });
const one =
	(key, fn, more) =>
	(J, B, o = {}) => {
		const F = frame(B);
		const hat = /^(cap|visor|beanie|beret|witch|headband|hairband|crown|bow|phonesup)$/.test(key);
		const [k, ky] = hat ? hatFit(ctx.list, F) : [1, 1];
		const q = key === 'phonesup' ? max(k, 0.94) : k;
		const h = key === 'phonesup' ? max(ky, 0.96) : ky;
		return head(
			key,
			b =>
				hat
					? b.in(mat([0, F.c[1] * (1 - h), (F.c[2] - 0.006) * (1 - q)], [0, 0, 0], [q, h, q]), () =>
							fn(b, F, o),
						)
					: fn(b, F, o),
			{
				look: /^(cap|visor|beret|witch|headband|hairband|bow|mask|gaiter|eyepatch)$/.test(key)
					? SOFT()
					: key === 'beanie'
						? SOFT(1)
						: undefined,
				...more,
			},
		);
	};
const NC = { cast: 0 };
export const HEADWEAR = {
	round: T('Round glasses', 'eyes', specs('round')),
	square: T('Square glasses', 'eyes', specs('square')),
	half: T('Half-rim glasses', 'eyes', specs('half')),
	cateye: T('Cat-eye glasses', 'eyes', specs('cateye')),
	shades: T('Shades', 'eyes', specs('shades')),
	roundshades: T('Round shades', 'eyes', specs('roundshades')),
	eyepatch: T(
		'Eyepatch',
		'eyes',
		one(
			'eyepatch',
			(b, F, o) => {
				const s = o.side === 'right' ? -1 : 1;
				const ex = F.ex * s;
				b.grid(
					(u, v) => {
						const a = TAU * u;
						const k = v < 0.5 ? v * 2 : 2 - v * 2;
						const x = 0.0315 * spow(cos(a), 0.85) * k;
						const y = (0.0265 * spow(sin(a), 0.85) + (sin(a) < 0 ? -0.0045 * abs(sin(a)) : 0)) * k;
						return F.skin(atan2(ex + x, 0.092), F.ey + y - 0.001, v < 0.5 ? 0.0125 - 0.006 * k ** 3 : 0.0045);
					},
					36,
					14,
					{ raw: 1, soft: 1, col: R(0) },
				);
				b.grid(
					(u, v) => {
						const th = TAU * u;
						const q = TAU * v;
						const f = 0.5 + 0.5 * cos(th - atan2(ex, 0.092));
						const y = lerp(F.ey + 0.062, F.ey + 0.006, f ** 1.5);
						const r = smooth(0.35, 0.75, 0.5 + 0.5 * cos(th));
						const A = F.skin(clamp(th > PI ? th - TAU : th, -1.35, 1.35), y, 0.005);
						const Z = [sin(th) * 0.1235, y, F.c[2] + cos(th) * 0.1335];
						const p = [0, 1, 2].map(i => lerp(Z[i], A[i], r));
						return [
							p[0] + sin(th) * 0.0016 * cos(q),
							p[1] + 0.0042 * sin(q),
							p[2] + cos(th) * 0.0016 * cos(q),
						];
					},
					72,
					6,
					{ raw: 1, soft: 1, col: R(1) },
				);
			},
			NC,
		),
	),
	mask: T(
		'Face mask',
		'mouth',
		one(
			'mask',
			(b, F) => {
				maskShell(b, F, {
					a: 1.05,
					y1: t => lerp(F.ey - 0.026, F.ey - 0.04, t * t),
					y0: t => lerp(F.chin - 0.004, F.chin + 0.034, t * t),
					off: 0.0095,
					push: (th, v) => 0.0045 * bump(v, 0.62, 0.3) * bump(th, 0, 0.4),
				});
				earLoop(b, F, F.ey - 0.052);
			},
			NC,
		),
	),
	gaiter: T(
		'Pulled-up scarf',
		'mouth',
		one(
			'gaiter',
			(b, F) =>
				b.grid(
					(u, v) => {
						const th = TAU * u;
						const t = th > PI ? th - TAU : th;
						const f = smooth(1.75, 1.15, abs(t));
						const y = lerp(F.chin - 0.052, lerp(F.ey - 0.034, F.ey - 0.014, 0.5 + 0.5 * cos(th)), v);
						const low = max(0, F.chin + 0.012 - y);
						const A = F.skin(
							clamp(t, -1.35, 1.35),
							max(y, F.chin + 0.012),
							0.0085 + 0.0125 * smooth(F.my + 0.012, F.chin + 0.016, y) * smooth(1.2, 0.4, abs(t)),
						);
						const k = 1 + 0.025 * sin(v * 16 + th * 2) * (1 - v);
						const Z = [sin(th) * 0.098, y, F.c[2] + 0.006 + cos(th) * 0.106];
						const x = lerp(Z[0], A[0] * (1 - low * 2.2), f);
						const z = lerp(Z[2], A[2] - low * 0.55, f);
						return [x * k, y, F.c[2] + (z - F.c[2]) * k];
					},
					64,
					22,
					{ raw: 1, soft: 1, flip: false, col: (u, v) => R(v > 0.93 ? 1 : 0) },
				),
			NC,
		),
	),
	gasmask: T(
		'Gas mask',
		'mouth',
		one(
			'gasmask',
			(b, F) => {
				maskShell(b, F, {
					a: 1.02,
					y1: t => lerp(F.ey - 0.022, F.ey - 0.044, t * t),
					y0: t => lerp(F.chin - 0.006, F.chin + 0.03, t * t),
					off: 0.011,
					push: (th, v) => 0.012 * bump(v, 0.5, 0.3) * bump(th, 0, 0.38),
				});
				b.in(mat(F.skin(0, F.my + 0.002, 0.024), [PI / 2 - 0.1, 0, 0]), () =>
					b.lathe(
						[
							[0, 0.02],
							[0.0125, 0.02],
							[0.0145, 0.017],
							[0.0145, 0.004],
							[0.0165, 0],
							[0.0165, -0.008],
						],
						{ nu: 28, col: (u, v) => R(v < 0.35 ? 4 : v < 0.7 ? 5 : 2) },
					),
				);
				both(b, () =>
					b.in(mat(F.skin(0.62, F.my - 0.008, 0.014), [PI / 2, 0, -0.62]), () =>
						b.lathe(
							[
								[0, 0.034],
								[0.0175, 0.034],
								[0.02, 0.031],
								[0.02, 0.01],
								[0.017, 0.007],
								[0.017, -0.006],
							],
							{ nu: 28, col: (u, v) => R(v < 0.25 ? 5 : v < 0.62 ? 1 : 2) },
						),
					),
				);
				earLoop(b, F, F.ey - 0.05);
			},
			NC,
		),
	),
	cap: T(
		'Cap',
		'hat',
		one('cap', (b, F, o) => {
			const t = o.back ? PI : 0;
			dome(b, F, {
				y0: B1,
				up: 0.98,
				col: (u, v) => {
					const th = TAU * u + t;
					return R(abs(atan2(sin(th), cos(th))) < 0.82 && v < 0.8 && o.panel !== 0 ? 1 : 0);
				},
			});
			band(b, F, B1, 0.011, 0.0022, 0, { lift: 0.004 });
			visor(b, F, B1, { turn: t, len: 0.086, drop: 0.012, bend: 0.03 });
			b.blob([F.c[0], F.c[1] + 0.129, F.c[2] - 0.006], [0.0075, 0.0048, 0.0075], {
				nu: 14,
				nv: 8,
				soft: 1,
				col: R(1),
			});
		}),
		{ press: press(B1) },
	),
	visor: T(
		'Sun visor',
		'hat',
		one('visor', (b, F) => {
			const y0 = brimY(0.03, 0.008);
			const r = { x: 0.1225, y: 0.3, z: 0.1325 };
			band(b, F, y0, 0.036, 0.004, 0, { r });
			visor(b, F, y0, { r, len: 0.074, drop: 0.01, bend: 0.028, a: 1.1 });
			b.in(mat(rim(0.62, F, y0(0.62) + 0.03, r, 1.03), [0, 0.62, 0]), () =>
				b.plate(
					[
						[-0.0045, -0.012],
						[0.0045, -0.012],
						[0.0045, 0.016],
						[-0.0045, 0.016],
					],
					0.005,
					{ bevel: 0.0015, col: R(4) },
				),
			);
		}),
		{ press: { ...press(brimY(0.03, 0.008), { x: 0.1215, y: 0.3, z: 0.1315 }, 0.97), dip: { h: 0.036 } } },
	),
	beanie: T(
		'Beanie',
		'hat',
		one('beanie', (b, F, o) => {
			const s = o.slouch || 0;
			dome(b, F, {
				y0: B1,
				nu: 78,
				r: { x: 0.1235, y: 0.14, z: 0.1335 },
				up: 1 + s * 0.22,
				f: (th, v) => 1 + 0.006 * cos(th * 26) * (1 - v),
			});
			band(b, F, B1, 0.04, 0.0085, 1, { rib: 1, lift: 0.012, r: { x: 0.123, y: 0.3, z: 0.133 } });
			if (o.pom !== 0)
				b.blob([F.c[0], F.c[1] + 0.148 * (1 + s * 0.2), F.c[2] - 0.008], 0.026, {
					nu: 28,
					nv: 20,
					soft: 1,
					f: (x, y, z, u, v) => {
						const k = 1 + 0.1 * sin(u * 63) * sin(v * 31);
						return [x * k, y * k, z * k];
					},
					col: R(4),
				});
		}),
		{ press: press(B1) },
	),
	beret: T(
		'Beret',
		'hat',
		one('beret', (b, F) => {
			band(b, F, B2, 0.014, 0.003, 1, { lift: 0.004 });
			b.grid(
				(u, v) => {
					const th = TAU * u;
					const yb = B2(th);
					const p = rim(th, F, yb + 0.008, DOME, 1);
					const w = (v - 0.34) / 0.66;
					const q = v < 0.34 ? lerp(1, 1.24, smooth(0, 0.34, v)) : lerp(1.24, 0, w ** 1.35);
					const y =
						v < 0.34
							? lerp(yb + 0.008, yb + 0.026, v / 0.34)
							: lerp(yb + 0.026, 0.118, smooth(0, 1, w) ** 0.7);
					return [
						F.c[0] + (p[0] - F.c[0]) * q + 0.026 * smooth(0, 0.5, v),
						F.c[1] + y + 0.012 * smooth(0.2, 1, v) - 0.1 * (p[0] - F.c[0]) * smooth(0, 0.4, v),
						F.c[2] + (p[2] - F.c[2]) * q - 0.01 * smooth(0, 0.5, v),
					];
				},
				56,
				24,
				{ raw: 1, soft: 1, col: R(0) },
			);
			b.tube(
				[
					[0.026, F.c[1] + 0.126, F.c[2] - 0.016],
					[0.028, F.c[1] + 0.144, F.c[2] - 0.016],
				],
				[0.0036, 0.0026],
				{ nu: 8, nv: 6, soft: 1, col: R(0) },
			);
		}),
		{ press: press(B2, { y: 0.122 }, 0.94) },
	),
	witch: T(
		'Witch hat',
		'hat',
		one('witch', (b, F) => {
			b.shell(
				(u, v) => {
					const th = TAU * u;
					const p = rim(th, F, B2(th) + 0.004, DOME, 1);
					const k = 1 + v * 0.95;
					return [
						F.c[0] + (p[0] - F.c[0]) * k,
						p[1] - 0.012 * v + 0.014 * sin(th * 2 + 0.6) * v * v,
						F.c[2] + (p[2] - F.c[2]) * k,
					];
				},
				64,
				9,
				0.0045,
				{ raw: 1, wrap: 1, soft: 1, col: (u, v, x, y, z, k) => R(k ? 3 : v > 0.93 ? 4 : 0) },
			);
			b.grid(
				(u, v) => {
					const th = TAU * u;
					const p = rim(th, F, B2(th) + 0.004, DOME, 1);
					const q = ((1 - v) ** 1.12 * (1 - 0.1 * sin(v * PI)) + 0.012) * (1 + 0.035 * sin(v * 17) * (1 - v));
					return [
						F.c[0] + (p[0] - F.c[0]) * q + 0.075 * v ** 2.2,
						p[1] + v * 0.225 - 0.034 * v ** 3,
						F.c[2] + (p[2] - F.c[2]) * q - 0.06 * v ** 1.7,
					];
				},
				48,
				30,
				{ raw: 1, soft: 1, col: R(0) },
			);
			band(b, F, B2, 0.026, 0.004, 1, { lift: 0.016, r: { x: 0.1185, y: 0.3, z: 0.1285 } });
			b.in(mat(rim(0, F, B2(0) + 0.02, { x: 0.1185, y: 0.3, z: 0.1285 }, 1.045), [-0.05, 0, 0]), () =>
				b.grid(
					(u, v) => {
						const a = TAU * u;
						const q = TAU * v;
						return [
							(0.0135 + 0.0028 * cos(q)) * spow(cos(a), 0.5),
							(0.0115 + 0.0028 * cos(q)) * spow(sin(a), 0.5),
							0.003 * sin(q),
						];
					},
					28,
					8,
					{ raw: 1, soft: 1, col: R(5) },
				),
			);
		}),
		{ press: press(B2, { x: 0.114, y: 0.08, z: 0.124 }, 0.93) },
	),
	headband: T(
		'Headband',
		'hat',
		one('headband', (b, F, o) => {
			band(b, F, brimY(0.034, 0.004), 0.024, 0.005, 0, { r: TALL });
			const p = rim(PI, F, 0.016, TALL, 1.05);
			if (o.tails)
				both(b, () =>
					b.shell(
						(u, v) => [
							p[0] + 0.004 + 0.03 * v + 0.01 * sin(v * 5),
							p[1] - 0.11 * v,
							p[2] - 0.01 - 0.03 * sin(v * 2.2) + (u - 0.5) * 0.018,
						],
						3,
						16,
						0.0026,
						{ raw: 1, soft: 1, col: R(0) },
					),
				);
		}),
		{ press: { ...press(brimY(0.034, 0.004), { x: 0.1205, y: 0.3, z: 0.1305 }, 0.97), dip: { h: 0.024 } } },
	),
	hairband: T(
		'Hairband and bow',
		'hat',
		one('hairband', (b, F, o) => {
			b.grid(
				(u, v) => {
					const a = lerp(-0.12, PI + 0.12, u);
					const q = TAU * v;
					const r = 0.1165;
					return [
						cos(a) * (r + 0.0026 * cos(q)),
						F.c[1] + sin(a) * (r + 0.014 + 0.0026 * cos(q)) - 0.004,
						F.c[2] + 0.012 + 0.0085 * sin(q),
					];
				},
				44,
				8,
				{ raw: 1, soft: 1, open: 1, col: R(1) },
			);
			if (o.bow !== 0) bow(b, [0.05, F.c[1] + 0.124, F.c[2] + 0.022], [-0.12, 0.22, -0.42], 0.92);
		}),
		ARCH([0.1165, 0.1305, -0.004, 0.012], 0.009, 1),
	),
	bow: T(
		'Big bow',
		'hat',
		one('bow', (b, F, o) =>
			bow(b, [0, F.c[1] + 0.108, F.c[2] - 0.084], [-0.6, 0, 0], 1.55 * (1 + (o.size || 0) * 0.4)),
		),
	),
	crown: T(
		'Crown',
		'hat',
		one('crown', (b, F) => {
			const n = 7;
			const y0 = F.c[1] + 0.098;
			const r = 0.064;
			const z = F.c[2] - 0.01;
			b.shell(
				(u, v) => {
					const th = TAU * u;
					const k = abs(((u * n) % 1) - 0.5) * 2;
					const h = lerp(0.02, 0.058, k ** 1.4) * v;
					return [sin(th) * (r + h * 0.22), y0 + h, z + cos(th) * (r + h * 0.22)];
				},
				n * 10,
				8,
				0.004,
				{ raw: 1, wrap: 1, soft: 1, col: R(5) },
			);
			for (let i = 0; i < n; i++) {
				const th = (i / n) * TAU;
				const q = r + 0.0138;
				b.blob([sin(th) * q, y0 + 0.062, z + cos(th) * q], 0.0062, { nu: 14, nv: 10, soft: 1, col: R(4) });
			}
			b.grid(
				(u, v) => {
					const th = TAU * u;
					const q = TAU * v;
					return [
						sin(th) * (r + 0.0045 * cos(q)),
						y0 + 0.004 + 0.005 * sin(q),
						z + cos(th) * (r + 0.0045 * cos(q)),
					];
				},
				56,
				8,
				{ raw: 1, soft: 1, col: R(5) },
			);
		}),
		{ stand: 1 },
	),
	halo: T(
		'Halo',
		'hat',
		one(
			'halo',
			(b, F) =>
				b.grid(
					(u, v) => {
						const th = TAU * u;
						const q = TAU * v;
						const r = 0.078;
						const t = 0.0058;
						return [
							sin(th) * (r + t * cos(q)),
							F.c[1] + 0.172 + t * sin(q) - 0.017 * cos(th),
							F.c[2] - 0.014 + cos(th) * (r + t * cos(q)),
						];
					},
					64,
					12,
					{ raw: 1, soft: 1, col: R(4) },
				),
			NC,
		),
	),
	phones: T(
		'Headphones',
		'hat',
		one('phonesup', (b, F) => {
			const r = 0.1285;
			b.grid(
				(u, v) => {
					const a = lerp(-0.02, PI + 0.02, u);
					const q = TAU * v;
					return [
						cos(a) * (r + 0.0062 * cos(q)),
						F.c[1] - 0.03 + sin(a) * (r + 0.04 + 0.0062 * cos(q)),
						F.c[2] + 0.002 + 0.013 * sin(q),
					];
				},
				48,
				12,
				{ raw: 1, soft: 1, open: 1, col: u => R(abs(u - 0.5) < 0.3 ? 0 : 3) },
			);
			both(b, () =>
				b.in(mat([0.121, F.c[1] - 0.044, F.c[2] + 0.002], [0, 0, -PI / 2]), () => {
					b.lathe(
						[
							[0, 0.0235],
							[0.023, 0.0235],
							[0.0262, 0.0205],
							[0.033, 0.019],
							[0.0372, 0.0145],
							[0.0372, 0.002],
							[0.033, -0.001],
						],
						{ nu: 40, col: (u, v) => R(v < 0.2 ? 4 : v < 0.36 ? 5 : 0) },
					);
					b.grid(
						(u, v) => {
							const t = TAU * u;
							const q = TAU * v;
							return [
								(0.0265 + 0.01 * cos(q)) * sin(t),
								-0.006 + 0.0085 * sin(q),
								(0.0265 + 0.01 * cos(q)) * cos(t),
							];
						},
						34,
						12,
						{ raw: 1, soft: 1, col: R(2) },
					);
				}),
			);
		}),
		ARCH([0.1285, 0.1685, -0.03, 0.002], 0.013),
	),
	studs: T(
		'Studs',
		'ears',
		one(
			'earrings',
			(b, F) =>
				both(b, () =>
					b.blob([0.1045, F.ey - 0.034, F.az - 0.01], 0.0042, { nu: 12, nv: 8, soft: 1, col: R(5) }),
				),
			NC,
		),
	),
	hoops: T(
		'Hoops',
		'ears',
		one(
			'earrings',
			(b, F, o) => {
				const r = 0.0145 * (1 + (o.size || 0) * 0.5);
				both(b, () =>
					b.grid(
						(u, v) => {
							const a = TAU * u;
							const q = TAU * v;
							return [
								0.1045 + 0.0014 * sin(q),
								F.ey - 0.036 - r + (r + 0.0014 * cos(q)) * cos(a),
								F.az - 0.012 + (r + 0.0014 * cos(q)) * sin(a),
							];
						},
						32,
						8,
						{ raw: 1, soft: 1, col: R(5) },
					),
				);
			},
			NC,
		),
	),
	drops: T(
		'Star drops',
		'ears',
		one(
			'earrings',
			(b, F) =>
				both(b, () => {
					b.tube(
						[
							[0.1045, F.ey - 0.034, F.az - 0.01],
							[0.105, F.ey - 0.056, F.az - 0.01],
						],
						0.001,
						{ nu: 6, nv: 6, soft: 1, col: R(5) },
					);
					b.in(mat([0.105, F.ey - 0.068, F.az - 0.01], [0, 0.5, 0]), () =>
						b.plate(
							Array.from({ length: 10 }, (_, i) => {
								const a = PI / 2 + (i / 5) * PI;
								const k = i % 2 ? 0.0058 : 0.0128;
								return [cos(a) * k, sin(a) * k];
							}),
							0.0042,
							{ bevel: 0.0014, col: R(4) },
						),
					);
				}),
			NC,
		),
	),
	clips: T(
		'Hair clips',
		'clip',
		one(
			'clips',
			(b, F) =>
				[0, 1].forEach(i => {
					const th = 0.8;
					const y = F.ey + 0.046 + i * 0.015;
					b.in(mat([sin(th) * 0.1175, y, F.c[2] + cos(th) * 0.129], [0, th, 0.22]), () =>
						b.plate(
							[
								[-0.021, -0.0036],
								[0.021, -0.0036],
								[0.021, 0.0036],
								[-0.021, 0.0036],
							],
							0.0045,
							{ bevel: 0.0014, col: R(i ? 1 : 0) },
						),
					);
				}),
			NC,
		),
	),
	xclip: T(
		'Cross clip',
		'clip',
		one(
			'clips',
			(b, F) => {
				for (const s of [0.72, -0.72])
					b.in(mat([sin(0.8) * 0.1185, F.ey + 0.052, F.c[2] + cos(0.8) * 0.13], [0, 0.8, s]), () =>
						b.plate(
							[
								[-0.022, -0.004],
								[0.022, -0.004],
								[0.022, 0.004],
								[-0.022, 0.004],
							],
							0.0048,
							{ bevel: 0.0014, col: R(0) },
						),
					);
			},
			NC,
		),
	),
	flower: T(
		'Flower',
		'clip',
		one(
			'clips',
			(b, F) =>
				b.in(mat([sin(1.02) * 0.1235, F.ey + 0.064, F.c[2] + cos(1.02) * 0.132], [-0.1, 1.02, 0]), () => {
					for (let i = 0; i < 6; i++) {
						const a = (i / 6) * TAU;
						b.in(mat([cos(a) * 0.0165, sin(a) * 0.0165, 0], [0, 0, a]), () =>
							b.blob([0, 0, 0], [0.015, 0.011, 0.0045], { nu: 16, nv: 10, soft: 1, col: R(0) }),
						);
					}
					b.blob([0, 0, 0.004], [0.0082, 0.0082, 0.0052], { nu: 14, nv: 8, soft: 1, col: R(4) });
				}),
			NC,
		),
	),
	// whole heads: these take the place of face and hair
	moon: T(
		'Moon head',
		'head',
		(J, B, o = {}) => {
			const F = frame(B);
			const r = 0.134 * (1 + (o.size || 0) * 0.3);
			const c = [0, F.ey + 0.02, F.ez - 0.078];
			const p = head('objecthead', b => {
				b.grid(
					(u, v) => {
						const th = TAU * u;
						const a = PI * (v - 0.5);
						return [c[0] + sin(th) * cos(a) * r, c[1] + sin(a) * r, c[2] + cos(th) * cos(a) * r];
					},
					64,
					40,
					{ raw: 1, soft: 1, col: R(0) },
				);
				b.tube(
					[
						[0, J[H('C_Neck')][1] - 0.012, J[H('C_Neck')][2] + 0.004],
						[0, F.chin + 0.004, F.az - 0.012],
					],
					[0.047, 0.04],
					{ nu: 24, nv: 8, soft: 1, col: R(0) },
				);
			});
			p.look = cells('moon', c, r, o);
			return p;
		},
		{ replaces: 1 },
	),
	screen: T(
		'Screen head',
		'head',
		(J, B, o = {}) => {
			const F = frame(B);
			const c = [0, F.ey + 0.024, F.ez - 0.07];
			const w = 0.134;
			const h = 0.112;
			const d = 0.098;
			const p = head('objecthead', b => {
				b.grid(
					(u, v) => {
						const t = TAU * u;
						const a = PI * (v - 0.5);
						const k = spow(cos(a), 0.22);
						return [
							c[0] + w * k * spow(sin(t), 0.22),
							c[1] + h * spow(sin(a), 0.22),
							c[2] + d * k * spow(cos(t), 0.22) - 0.01,
						];
					},
					72,
					40,
					{ raw: 1, soft: 1, col: R(0) },
				);
				b.grid(
					(u, v) => {
						const a = TAU * u;
						return [
							c[0] + 0.116 * v * spow(cos(a), 0.3),
							c[1] + 0.094 * v * spow(sin(a), 0.3),
							c[2] + d - 0.008 + 0.0065 * (1 - v ** 4),
						];
					},
					64,
					10,
					{ raw: 1, soft: 1, col: R(4) },
				);
				b.tube(
					[
						[0, J[H('C_Neck')][1] - 0.012, J[H('C_Neck')][2] + 0.004],
						[0, F.chin + 0.004, F.az - 0.012],
					],
					[0.047, 0.038],
					{ nu: 24, nv: 8, soft: 1, col: R(3) },
				);
				both(b, () => {
					b.tube(
						[
							[0.05, c[1] + h - 0.006, c[2]],
							[0.078, c[1] + h + 0.06, c[2] - 0.012],
						],
						0.003,
						{ nu: 8, nv: 10, soft: 1, col: R(5) },
					);
					b.blob([0.079, c[1] + h + 0.064, c[2] - 0.013], 0.0088, { nu: 14, nv: 10, soft: 1, col: R(1) });
					b.in(mat([w + 0.001, c[1] - 0.02, c[2] - 0.012], [0, 0, -PI / 2]), () =>
						b.lathe(
							[
								[0, 0.01],
								[0.018, 0.01],
								[0.021, 0.006],
								[0.021, -0.002],
							],
							{ nu: 26, col: (u, v) => R(v < 0.4 ? 1 : 3) },
						),
					);
				});
			});
			p.look = cells('screen', c, 0.1, o);
			return p;
		},
		{ replaces: 1 },
	),
};

export const CELLS = ['rest', 'smile', 'grin', 'open', 'frown', 'oh', 'angry', 'sleep'];
function cells(kind, c, r, o = {}) {
	const scr = kind === 'screen';
	const ink = o.ink || (scr ? '#7dfff0' : '#5c4a74');
	const draw = () => {
		const cv = take(2048, 1024);
		const g = cv.getContext('2d');
		CELLS.forEach((m, i) => {
			g.save();
			g.translate((i % 4) * 512 + 256, (i >> 2) * 512 + 256);
			g.lineCap = g.lineJoin = 'round';
			g.strokeStyle = g.fillStyle = ink;
			const Q = (p, w = 15) => {
				g.lineWidth = w;
				path(g, p);
				g.stroke();
			};
			if (!scr) {
				const y = 38;
				if (m === 'rest') {
					Q([
						[-122, y + 10],
						[-70, y + 14],
						[0, y - 14],
						[70, y + 14],
						[122, y + 10],
					]);
					for (const s of [-1, 1])
						Q(
							[
								[s * 128, y - 14],
								[s * 136, y + 4],
								[s * 120, y + 14],
							],
							13,
						);
				}
				if (m === 'smile') {
					Q([
						[-122, y - 14],
						[-60, y + 38],
						[0, y + 46],
						[60, y + 38],
						[122, y - 14],
					]);
					for (const s of [-1, 1])
						Q(
							[
								[s * 136, y - 4],
								[s * 118, y - 28],
							],
							13,
						);
				}
				if (m === 'frown')
					Q([
						[-104, y + 42],
						[-50, y - 4],
						[0, y - 12],
						[50, y - 4],
						[104, y + 42],
					]);
				if (m === 'oh') {
					g.beginPath();
					g.ellipse(0, y + 14, 34, 44, 0, 0, TAU);
					g.fill();
				}
				if (m === 'sleep')
					Q([
						[-70, y + 8],
						[0, y + 20],
						[70, y + 6],
					]);
				if (m === 'angry') {
					const W = 132;
					const top = x => y + 34 * (x / W) ** 2 - 14;
					const H0 = 62;
					const n = 9;
					const L = Array.from({ length: 25 }, (_, k) => {
						const x = lerp(-W, W, k / 24);
						return [x, top(x)];
					});
					const U = L.map(([x]) => [x, top(x) + H0 * (1 - 0.25 * (x / W) ** 2)]).reverse();
					const shape = () => {
						g.beginPath();
						[...L, ...U].forEach(q => g.lineTo(...q));
						g.closePath();
					};
					shape();
					g.fillStyle = '#fbfaf4';
					g.fill();
					g.lineWidth = 11;
					g.beginPath();
					for (let k = 0; k <= n * 2; k++) {
						const x = lerp(-W, W, k / (n * 2));
						g.lineTo(x, top(x) + H0 * 0.46 + (k % 2 ? 13 : -13));
					}
					g.stroke();
					g.lineWidth = 14;
					shape();
					g.stroke();
				}
				if (/open|grin/.test(m)) {
					const W = m === 'open' ? 88 : 146;
					const D = m === 'grin' ? 112 : 128;
					const lip = () => {
						g.beginPath();
						g.moveTo(-W, y - 16);
						g.quadraticCurveTo(0, y + 6, W, y - 16);
						g.bezierCurveTo(W * 0.9, y + D * 0.7, W * 0.45, y + D, 0, y + D);
						g.bezierCurveTo(-W * 0.45, y + D, -W * 0.9, y + D * 0.7, -W, y - 16);
					};
					g.save();
					lip();
					g.fillStyle = '#272a4c';
					g.fill();
					g.clip();
					g.fillStyle = o.tongue || '#6474c8';
					dot(g, 0, y + D * 0.94, W * 0.5, D * 0.42);
					g.fillStyle = '#fbfaf4';
					const n = m === 'open' ? 0 : 8;
					for (let k = 0; k < n; k++) {
						const x = lerp(-W, W, (k + 0.5) / n);
						const h = k === 1 || k === n - 2 ? 50 : 32;
						poly(g, [
							[x - W / n, y - 26],
							[x + W / n, y - 26],
							[x, y + h - 6],
						]);
						poly(g, [
							[x - W / n, y + D + 14],
							[x + W / n, y + D + 14],
							[x, y + D - h * 0.72 - 26 * cos((x / W) * 1.4) + 20],
						]);
					}
					g.restore();
					g.lineWidth = 13;
					lip();
					g.stroke();
				}
			} else {
				const E = f => {
					for (const s of [-1, 1]) {
						g.save();
						g.translate(s * 108, -34);
						g.scale(s, 1);
						f();
						g.restore();
					}
				};
				const eye = () => {
					g.beginPath();
					g.roundRect(-25, -46, 50, 92, 20);
					g.fill();
				};
				if (/rest|open|oh/.test(m)) E(eye);
				if (/smile|grin/.test(m))
					E(() =>
						Q(
							[
								[-38, 20],
								[0, -30],
								[38, 20],
							],
							20,
						),
					);
				if (m === 'frown')
					E(() => {
						g.rotate(0.3);
						eye();
					});
				if (m === 'angry')
					E(() => {
						g.beginPath();
						g.moveTo(-44, 6);
						g.lineTo(46, -40);
						g.lineTo(40, 38);
						g.quadraticCurveTo(0, 52, -36, 38);
						g.fill();
					});
				if (m === 'sleep')
					E(() =>
						Q(
							[
								[-38, 0],
								[0, 22],
								[38, 0],
							],
							18,
						),
					);
				if (m === 'rest')
					Q(
						[
							[-34, 78],
							[0, 92],
							[34, 78],
						],
						14,
					);
				if (m === 'smile')
					Q(
						[
							[-52, 66],
							[0, 104],
							[52, 66],
						],
						16,
					);
				if (m === 'grin') {
					g.beginPath();
					g.moveTo(-76, 58);
					g.lineTo(76, 58);
					g.quadraticCurveTo(60, 128, 0, 128);
					g.quadraticCurveTo(-60, 128, -76, 58);
					g.fill();
				}
				if (m === 'open') dot(g, 0, 92, 36, 34);
				if (m === 'frown')
					Q(
						[
							[-44, 104],
							[0, 74],
							[44, 104],
						],
						16,
					);
				if (m === 'oh') {
					g.lineWidth = 14;
					g.beginPath();
					g.arc(0, 92, 20, 0, TAU);
					g.stroke();
				}
				if (m === 'angry')
					Q(
						[
							[-52, 96],
							[-26, 80],
							[0, 96],
							[26, 80],
							[52, 96],
						],
						14,
					);
				if (m === 'sleep')
					Q(
						[
							[-16, 88],
							[0, 88],
							[16, 88],
						],
						14,
					);
			}
			g.restore();
		});
		return cv;
	};
	const t = lend(draw, t => {
		t.colorSpace = THREE.NoColorSpace;
		t.premultiplyAlpha = true;
		t.anisotropy = 8;
	});
	return {
		decal: t,
		own: 1,
		moods: 1,
		dec: scr ? [c[0], c[1], 0.205, 0.172] : [c[0], c[1], r * 1.92, r * 1.92],
		key: 'cells' + kind,
		design: `{ int ri = int(vG + .5); c = uC[ri]; gl = ri == 0 ? ${scr ? '.5' : '0.'} : .3; me = ri == 5 ? 1. : 0.; vec2 q = (R.xy - uDec.xy) / uDec.zw + .5; bool on = ${scr ? 'ri == 4' : 'ri == 0 && R.z > uEye.z - .078'}; ${scr ? 'if (on) { c = uC[2] + uC[4] * (.05 + .035 * sin(R.y * 2600.)); gl = .9; }' : 'if (ri == 0) { vec3 m = R - vec3(uDec.xy, uEye.z - .078); float cr = smoothstep(.030, .028, length(m - vec3(.085, .075, .060))) + smoothstep(.019, .017, length(m - vec3(-.095, -.040, .085))) + smoothstep(.024, .022, length(m - vec3(-.060, .105, .055))) + smoothstep(.040, .038, length(m - vec3(.030, .040, -.125))); c *= 1. - .10 * min(cr, 1.); }'} if (on && q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { float f = floor(uFx.x + .5); vec4 d = texture2D(tDecal, (clamp(q, .004, .996) + vec2(mod(f, 4.), 1. - floor(f / 4.))) / vec2(4., 2.)); c = toL(toS(c) * (1. - d.a) + d.rgb); ${scr ? 'em = d.a * 1.1;' : ''} } }`,
	};
}
// Which drawn mood fits the current face shapes best
export const moodCell = w => {
	const v = k => w[k] || 0;
	if (v('eye_close') > 0.55 && v('mth_joy') < 0.3) return 7;
	return [
		[0, 0.22],
		[1, v('mth_fun') + v('mth_up') + v('brw_joy') * 0.2],
		[2, v('mth_joy') + v('ha_fung1_up') * 0.2],
		[3, v('mth_a') * 1.2 + v('mth_e') + v('mth_surprised')],
		[4, v('mth_down') + v('mth_sorrow') + v('brw_sorrow') * 0.5],
		[5, v('mth_o') * 1.6 + v('mth_u')],
		[6, v('mth_angry') + v('brw_angry') * 0.55 + v('mth_i') * 0.5],
	].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
};
// Holds hair inside a hat
export function onHair(spec) {
	return (p, list) => {
		const src = p.src;
		const hair = list.filter(q => q.kind === 'hair' && q.idx.length);
		if (!src || !hair.length || !p.rest) return;
		const F = frame(src);
		const n = p.n;
		const m = [0, 0, 0];
		const M = [0, 0, 0];
		let a = 0;
		let b = 0;
		for (let i = 0; i < n * 3; i++) {
			m[i % 3] += p.rest[i] / n;
			M[i % 3] += p.pos[i] / n;
		}
		for (let i = 0; i < n * 3; i++) {
			a += (p.rest[i] - m[i % 3]) ** 2;
			b += (p.pos[i] - M[i % 3]) ** 2;
		}
		const k = sqrt(b / (a || 1));
		const o = [0, 1, 2].map(c => M[c] - k * m[c]);
		const arch = spec.dip.arch;
		const N = arch ? 36 : 72;
		const W = arch ? spec.dip.w : 0;
		const H = spec.dip.h || 0;

		const at = (X, i, far) => {
			const x = (X[i * 3] - o[0]) / k;
			const y = (X[i * 3 + 1] - o[1]) / k - F.c[1];
			const z = (X[i * 3 + 2] - o[2]) / k - F.c[2];
			if (arch) {
				const d = abs(z - arch[3]);
				const v = y - arch[2];
				return [atan2(v, x), hypot(x, v), smooth(W + far, W, d) * smooth(-0.02, 0.015, v)];
			}
			const q = z + 0.006;
			const th = atan2(x, q);
			const y1 = spec.y0(atan2(x / spec.r.x, q / spec.r.z));
			return [th, hypot(x, q), smooth(y1 - far, y1, y) * smooth(y1 + H + far, y1 + H, y)];
		};
		const slot = t =>
			arch ? clamp(Math.round((t / PI) * (N - 1)), 0, N - 1) : ((Math.round((t / TAU) * N) % N) + N) % N;
		const flat = t =>
			arch ? 1 / hypot(cos(t) / arch[0], sin(t) / arch[1]) : 1 / hypot(sin(t) / spec.r.x, cos(t) / spec.r.z);
		const L = Array.from({ length: N }, () => []);
		const skin = new Float32Array(N);
		for (const q of list)
			if (q.kind === 'face' || q.kind === 'skin')
				for (let i = 0; i < q.n; i++) {
					const g = at(q.pos, i, 0.006);
					if (g[2] > 0.3 && g[1] < 0.15) skin[slot(g[0])] = max(skin[slot(g[0])], g[1]);
				}
		for (const q of hair) {
			const I = q.idx;
			const X = q.pos;
			const T = new Float32Array(12);
			for (let t = 0; t < I.length; t += 3) {
				for (let c = 0; c < 3; c++) {
					const u = X[I[t] * 3 + c];
					const v = X[I[t + 1] * 3 + c];
					const w = X[I[t + 2] * 3 + c];
					T[c] = (u + v + w) / 3;
					T[3 + c] = (u + v) / 2;
					T[6 + c] = (v + w) / 2;
					T[9 + c] = (w + u) / 2;
				}
				for (let e = 0; e < 4; e++) {
					const g = at(T, e, 0.002);
					if (g[2] > 0.5 && g[1] < 0.3) L[slot(g[0])].push(g[1]);
				}
			}
		}
		const far = L.map(l => {
			l.sort((x, y) => x - y);
			return l.length < 3 ? 0 : l[Math.floor((l.length - 1) * 0.93)];
		});
		const near = L.map((l, i) => {
			let e = 1;
			while (e < l.length && (l[e] - l[e - 1] < 0.022 || l[e] < 0.165)) e++;
			return far[i] ? l[Math.floor((e - 1) * 0.93)] : 0;
		});
		const wide = far.filter((v, i) => v - near[i] > 0.015).length > N * 0.45;
		let R = wide ? far : near;
		let low = Array.from(skin);
		if (R.filter(Boolean).length < N * 0.4) return;
		const wrapI = i => (arch ? clamp(i, 0, N - 1) : (i + N) % N);
		for (let q = 0; q < 8 && R.some(v => !v); q++)
			R = R.map((v, i) => v || max(R[wrapI(i - 1)], R[wrapI(i + 1)]));
		R = R.map((v, i) => [R[wrapI(i - 1)], v, R[wrapI(i + 1)]].sort((x, y) => x - y)[1]);
		if (!wide) {
			const g = arch ? 2 : 4;
			const span = (T, fn) =>
				T.map((_, i) => {
					let v = T[i];
					for (let e = -g; e <= g; e++) v = fn(v, T[wrapI(i + e)]);
					return v;
				});
			const base = span(span(R, min), max);
			R = R.map((v, i) => min(v, base[i] + 0.004));
		}
		for (let q = 0; q < 3; q++) {
			R = R.map((v, i) => (R[wrapI(i - 1)] + v * 2 + R[wrapI(i + 1)]) / 4);
			low = low.map((v, i) => max(v, (low[wrapI(i - 1)] + low[wrapI(i + 1)]) / 2));
		}
		R = R.map((v, i) => max(spec.dip.on ? v : v - min(0.0055, max(0, v - low[i]) * 0.3), low[i] + 0.0025)); // pressed in a little, less where the hair is thin, never into the skin
		const ends = i => {
			const t = (i / (N - 1)) * PI;
			return min(t, PI - t);
		};
		if (spec.dip.slip) R = R.map((v, i) => lerp(min(v, low[i] + 0.0035), v, smooth(0.0, 0.2, ends(i)))); // slip: the ends run under the hair
		let own = new Array(N).fill(0);
		for (let i = 0; i < n; i++) {
			const g = at(p.pos, i, 0.012);
			if (g[2] < 0.4) continue;
			const e = slot(g[0]);
			own[e] = own[e] ? min(own[e], g[1]) : g[1];
		}
		if (!own.some(Boolean)) own = own.map((_, i) => flat(arch ? (i / (N - 1)) * PI : (i / N) * TAU));
		for (let q = 0; q < N && own.some(v => !v); q++)
			own = own.map((v, i) => v || own[wrapI(i - 1)] || own[wrapI(i + 1)]);
		for (let q = 0; q < 2; q++) own = own.map((v, i) => (own[wrapI(i - 1)] + v * 2 + own[wrapI(i + 1)]) / 4);
		const inner = t => {
			const f = arch ? clamp((t / PI) * (N - 1), 0, N - 1.001) : ((((t / TAU) * N) % N) + N) % N;
			const i = Math.floor(f);
			return lerp(own[wrapI(i)], own[wrapI(i + 1)], f - i);
		};
		const out = t => {
			const f = arch ? clamp((t / PI) * (N - 1), 0, N - 1.001) : ((((t / TAU) * N) % N) + N) % N;
			const i = Math.floor(f);
			return lerp(R[wrapI(i)], R[wrapI(i + 1)], f - i);
		};
		const shift = (X, i, t, d) => {
			if (arch) {
				X[i * 3] += cos(t) * d * k;
				X[i * 3 + 1] += sin(t) * d * k;
			} else {
				X[i * 3] += sin(t) * d * k;
				X[i * 3 + 2] += cos(t) * d * k;
			}
		};
		if (!spec.dip.on)
			for (const q of hair)
				for (let i = 0; i < q.n; i++) {
					const [t, r, w] = at(q.pos, i, 0.012);
					if (!w || (arch && (t < 0 || t > PI)) || (spec.dip.slip && min(t, PI - t) < 0.24)) continue;
					const e = out(t) - 0.0015;
					if (r > e && r < e + 0.045) shift(q.pos, i, t, -min(r - e, 0.018) * w);
				}
		for (let i = 0; i < n; i++) {
			const [t] = at(p.pos, i, 1);
			const u = arch ? clamp(t < -PI / 2 ? PI : t, 0, PI) : t;
			shift(p.pos, i, u, out(u) - inner(u));
			if (spec.dip.slip) {
				const e = min(u, PI - u);
				const m = (F.c[2] + arch[3]) * k + o[2];
				if (e < 0.62) p.pos[i * 3 + 2] = m + (p.pos[i * 3 + 2] - m) * lerp(0.12, 1, smooth(0.04, 0.62, e));
			}
		}
	};
}

export function standOn(p, list) {
	let on = list.filter(q => q.kind === 'hair' && q.idx.length);
	if (!on.length) on = list.filter(q => q.kind === 'face' || q.kind === 'skin');
	const X = p.pos;
	const n = p.n;
	if (!on.length || !n) return;
	let lo = 9;
	let cx = 0;
	let cz = 0;
	let r = 0;
	let m = 0;
	for (let i = 0; i < n; i++) {
		lo = min(lo, X[i * 3 + 1]);
		cx += X[i * 3] / n;
		cz += X[i * 3 + 2] / n;
	}
	for (let i = 0; i < n; i++)
		if (X[i * 3 + 1] < lo + 0.01) {
			r += hypot(X[i * 3] - cx, X[i * 3 + 2] - cz);
			m++;
		}
	r /= m;
	const N = 32;
	const top = new Array(N).fill(-9);
	for (const q of on) {
		const I = q.idx;
		const Y = q.pos;
		for (let t = 0; t < I.length; t += 3)
			for (let e = 0; e < 6; e++) {
				const a = I[t + (e % 3)] * 3;
				const b = I[t + ((e + 1) % 3)] * 3;
				const f = e < 3 ? 0 : 0.5;
				const x = lerp(Y[a], Y[b], f) - cx;
				const y = lerp(Y[a + 1], Y[b + 1], f);
				const z = lerp(Y[a + 2], Y[b + 2], f) - cz;
				if (abs(hypot(x, z) - r) > 0.01 || y < lo - 0.08) continue;
				const k = ((Math.round((atan2(x, z) / TAU) * N) % N) + N) % N;
				top[k] = max(top[k], y);
			}
	}
	let L = top.map((y, k) => [sin((k / N) * TAU) * r, cos((k / N) * TAU) * r, y]).filter(q => q[2] > -8);
	if (L.length < N * 0.4) return;
	const mid = L.map(q => q[2]).sort((a, b) => a - b)[L.length >> 1];
	L = L.filter(q => abs(q[2] - mid) < 0.03);
	let a = 0;
	let bx = 0;
	let bz = 0;
	for (const q of L) a += q[2] / L.length;
	for (let e = 0; e < 60; e++) {
		let gx = 0;
		let gz = 0;
		let g = 0;
		for (const q of L) {
			const d = q[2] - a - bx * q[0] - bz * q[1];
			g += d;
			gx += d * q[0];
			gz += d * q[1];
		}
		a += g / L.length;
		bx += gx / L.length / (r * r);
		bz += gz / L.length / (r * r);
	}
	const T = 0.2;
	const l = hypot(bx, bz);
	if (l > T) {
		bx *= T / l;
		bz *= T / l;
	}
	const rest = L.map(q => q[2] - a - bx * q[0] - bz * q[1]).sort((x, y) => x - y);
	const y0 = a + rest[Math.floor((rest.length - 1) * 0.75)] - 0.0025;
	const u = 1 / hypot(bx, 1, bz);
	const ax = -bx * u;
	const ay = u;
	const az = -bz * u;
	const c = ay;
	const w = 1 / (1 + c);
	const turn = (x, y, z) => {
		const kx = az;
		const kz = -ax;
		const d = kx * x + kz * z;
		return [x * c - kz * y + kx * d * w, y * c + kz * x - kx * z, z * c + kx * y + kz * d * w];
	};
	for (let i = 0; i < n; i++) {
		const v = turn(X[i * 3] - cx, X[i * 3 + 1] - lo, X[i * 3 + 2] - cz);
		X[i * 3] = cx + v[0];
		X[i * 3 + 1] = y0 + v[1];
		X[i * 3 + 2] = cz + v[2];
		if (p.nor) {
			const g = turn(p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]);
			p.nor[i * 3] = g[0];
			p.nor[i * 3 + 1] = g[1];
			p.nor[i * 3 + 2] = g[2];
		}
	}
}
// dip: for pieces that do not cover the crown
function dipHair(P, n, F, { y0, r, k, dip }, [fx, fy]) {
	for (let i = 0; i < n; i++) {
		const x = P[i * 3] / fx;
		const y = (P[i * 3 + 1] - F.c[1]) / fy;
		const z = (P[i * 3 + 2] - F.c[2]) / fx;
		let w;
		let l;
		let R;
		if (dip.arch) {
			const [rx, ry, cy, cz] = dip.arch;
			const d = abs(z - cz);
			if (d > dip.w + 0.013 || y < 0.012) continue;
			w = smooth(dip.w + 0.013, dip.w, d) * smooth(0.012, 0.04, y);
			l = hypot(x / rx, (y - cy) / ry);
			R = hypot(x, y - cy);
			if (l <= k) continue;
			const s = 1 - min(1 - k / l, 0.02 / R) * w;
			P[i * 3] = x * s * fx;
			P[i * 3 + 1] = F.c[1] + (cy + (y - cy) * s) * fy;
		} else {
			const q = z + 0.006;
			const yb = y0(atan2(x / r.x, q / r.z));
			w = smooth(yb - 0.01, yb, y) * smooth(yb + dip.h + 0.01, yb + dip.h, y);
			if (!w) continue;
			l = hypot(x / r.x, q / r.z);
			R = hypot(x, q);
			if (l <= k || l > 1.38) continue;
			const s = 1 - min(1 - k / l, 0.02 / R) * w;
			P[i * 3] = x * s * fx;
			P[i * 3 + 2] = F.c[2] - 0.006 + q * s * fx;
		}
	}
}
export function pressHair(P, n, F, press, fit = [1, 1]) {
	const { y0, r, k } = press;
	const [fx, fy] = fit;
	if (press.dip) return; /* see onHair: these lie on the hair */
	const open = r.y >= 0.19;
	for (let i = 0; i < n; i++) {
		const x = P[i * 3] / fx;
		const y = (P[i * 3 + 1] - F.c[1]) / fy;
		const z = (P[i * 3 + 2] - F.c[2] + 0.006) / fx;
		const th = atan2(x / r.x, z / r.z);
		const yb = y0(th);
		let w = smooth(yb - 0.014, yb + 0.01, y);
		if (open) w *= smooth(yb + 0.066, yb + 0.04, y);
		if (!w) continue;
		const l = open ? hypot(x / r.x, z / r.z) : hypot(x / r.x, y / r.y, z / r.z);
		if (l <= k) continue;
		if (open) w *= smooth(1.38, 1.14, l);
		const s = lerp(1, k / l, w);
		P[i * 3] = x * s * fx;
		if (!open) P[i * 3 + 1] = F.c[1] + y * s * fy;
		P[i * 3 + 2] = F.c[2] - 0.006 + z * s * fx;
	}
}
// Colours each piece starts with: main, second, dark, third, accent (lights, lenses, gems), metal
const START = {
	moon: ['#d3d6e0', '#8c8fa6', '#5c4a74', '#a9adbe', '#6474c8', '#d4d8e4'],
	screen: ['#e9ebf2', '#ff5a3c', '#101a24', '#3b3f4e', '#38e0d0', '#c9ccd8'],
	shades: ['#1c1d26', '#1c1d26', '#15161d', '#3b3f4e', '#1c1d2a', '#d4d8e4'],
	roundshades: ['#c9a24a', '#c9a24a', '#15161d', '#3b3f4e', '#5a1f2e', '#e6c25a'],
	halo: ['#ffe27a', '#ffe27a', '#ffe27a', '#ffe27a', '#ffe27a', '#ffe27a'],
	crown: ['#e6b84a', '#e6b84a', '#b9862a', '#b9862a', '#e8343c', '#f0c95a'],
	witch: ['#3a2a5e', '#c8553a', '#1c1430', '#241a3e', '#c8553a', '#e6c25a'],
	gasmask: ['#2b2e3a', '#8f94a8', '#15161d', '#3b3f4e', '#c8ff3a', '#a9aebf'],
	flower: ['#ffd1dc', '#ff9cb8', '#c4506f', '#ff9cb8', '#ffd21f', '#e6c25a'],
	cap: ['#e8343c', '#f6f1e7', '#15161d', '#8e1f2f', '#ffc52e', '#d4d8e4'],
	beanie: ['#3a7bea', '#f6f1e7', '#15161d', '#1f3f8f', '#f6f1e7', '#d4d8e4'],
	mask: ['#23252f', '#3b3f4e', '#15161d', '#3b3f4e', '#c8ff3a', '#d4d8e4'],
	bow: ['#e8343c', '#c4202e', '#8e1f2f', '#8e1f2f', '#ffc52e', '#e6c25a'],
};
for (const k in HEADWEAR)
	HEADWEAR[k].c =
		START[k] ||
		(/round|square|half|cateye/.test(k)
			? ['#23252f', '#23252f', '#15161d', '#3b3f4e', '#dff0ff', '#d4d8e4']
			: ['#23252f', '#f6f1e7', '#15161d', '#3b3f4e', '#ffc52e', '#d4d8e4']);
export const layOnHair = W => {
	for (const k in W) {
		const d = W[k];
		const mk = d.make;
		if ((!d.press?.dip && !d.stand) || d.laid) continue;
		d.laid = 1;
		d.make = (...a) => {
			const r = mk(...a);
			for (const p of [].concat(r)) if (p?.pos) p.settle = d.stand ? standOn : onHair(d.press);
			return r;
		};
	}
};
layOnHair(HEADWEAR);
