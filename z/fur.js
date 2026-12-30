// Fur coats: flat areas of colour with a few clean, pointed edges, drawn from the rest pose
import { H } from './avatar.js';
const f = v => (+v).toFixed(4);
// a: distance from the middle
const HEAD = (E, J) => {
	const n = J[H('C_Neck')];
	const s = J[H('L_UpperArm')];
	const w = J[H('L_Hand')];
	const h = J[H('L_UpperLeg')];
	const a = J[H('L_Foot')];
	return `float a = abs(R.x), ey = R.y - uEye.y, ex = a - uEye.x, u = a / uEye.x; bool hd = isFace > .5 || R.y > ${f(E.chin - 0.05)} && (a > .052 || R.z > uEye.z - .024), fr = hd && R.z > uEye.z - .050; float armT = clamp((a - ${f(s[0])}) / ${f(w[0] - s[0])}, 0., 1.3) * step(${f(s[1] - 0.16)}, R.y) * (hd ? 0. : 1.), legT = hd ? 0. : clamp((${f(h[1])} - R.y) / ${f(h[1] - a[1])}, 0., 1.2), back = uEye.z - .088 - R.z; bool torso = !hd && armT < .02 && legT <= 0., neckf = torso && vG > 6.5; if (neckf) torso = false;`;
}; // neckf: fur or feathers standing round the neck
const FN = `float zg(float x, float n){ float t = fract(x * n); return abs(t - .5) * 2.; } float cap(vec2 p, vec2 a, vec2 b, float r0, float r1){ vec2 q = p - a, d = b - a; float t = clamp(dot(q, d) / dot(d, d), 0., 1.); return mix(r0, r1, t) - length(q - d * t); } float edge(float d){ float w = fwidth(d) * .75; return smoothstep(-w, w, d); } float oval(vec2 p, vec2 r){ vec2 q = p / r; float k = length(q), j = length(q / r); return k < 1e-3 ? min(r.x, r.y) : k * (1. - k) / j; }
vec3 fh(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
vec4 cell(vec3 p){ vec3 b = floor(p - .5); vec4 o = vec4(9.); for (int i = 0; i < 8; i++) { vec3 q = b + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1)), h = fh(q + 7.), d = q + .5 + (h - .5) * .56 - p; float l = length(d) / mix(.80, 1.12, h.z); if (l < o.x) o = vec4(l, h.x, d.xy); } return o; }
float blob(vec3 p){ vec3 i = floor(p), g = fract(p); g = g * g * (3. - 2. * g); float s = 0.; for (int k = 0; k < 8; k++) { vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)), w = mix(1. - g, g, o); s += fh(i + o).x * w.x * w.y * w.z; } return s; }`;
const put = (i, d, k = 1) => `c = mix(c, uC[${i}], edge(${d})${k === 1 ? '' : ' * ' + f(k)});`;
const shade = (i, d, k) => `c = mix(c, mix(c, uC[${i}], ${f(k)}), edge(${d}));`;
// the building blocks Pale lower face: rises to the nose, dips under the eyes, ends in the cheek fluff
const MUZZLE = (lift = 0, sweep = 0) =>
	`float lowf = -.040 + ${f(lift)}${sweep ? ` - ${f(0.075 * sweep)} * smoothstep(.030, .112, a + max(0., back + .062) * 1.25)` : ''} + exp(-a * a / .00042) * .026 + smoothstep(.055, .105, a) * .010 - ey + (zg(a + R.y * .3, 34.) - .5) * ${f(0.006 * (1 - sweep))} * smoothstep(.055, .085, a) - max(0., back + .013) * .62 * smoothstep(-.110, -.062, ey);`;

const PALE = (lift = 0, o = {}) =>
	o.sweep && (o.pale || 0) >= -0.96
		? `if (hd || neckf || torso && ey > -.235 && a < .085) { ${MUZZLE(lift + (o.pale || 0) * 0.042, o.sweep)} float pl = min(lowf, -back - .002 + .034 * smoothstep(-.125, -.070, ey)); ${put(1, 'pl')} } ${o.belly === 0 ? '' : `if (torso && (ey <= -.235 || a >= .085)) { float bib = min(.052 - a, R.z); ${put(1, 'bib')} }`}`
		: `${(o.pale || 0) < -0.96 ? '' : `if (hd) { ${MUZZLE(lift + (o.pale || 0) * 0.042, o.sweep || 0)} ${put(1, 'lowf')} }`} ${o.belly === 0 ? '' : `if (torso) { float bib = min(.052 - a + (zg(R.y + a * .4, 26.) - .5) * .010, R.z); ${put(1, 'bib')} } if (neckf) { ${put(1, '-back - .004')} }`}`;
// Socks and gloves with pointed tops. s: longer or shorter
const ENDS = (hand, foot, o = {}, k = 3) => {
	const s = (o.sock || 0) * 0.3;
	return `if (!hd) { ${put(k, `max(armT - ${f(hand - s)} + (zg(atan(R.y - uDec.w - .085, R.z), .95) - .5) * .06, legT - ${f(foot - s)} + (zg(atan(ex, R.z), .95) - .5) * .06)`)} }`;
};
// A darker cap from the crown down the back of the neck and the spine
const CAP = (k, w = 0, o = {}) => {
	const q = o.cap ?? k;
	return q > 0
		? `{ float cp = hd ? min(length(vec2(back - .058, (ey + .034) * .88)) - ${f(0.112 - w)}, .090 + ${f(w)} - a + max(0., ey - .02) * 1.4) : torso ? min(.030 + ${f(w)} - a + (zg(R.y, 17.) - .5) * .014, -R.z) : -1.; ${shade(2, 'cp', q)} }`
		: '';
};
const DOTS = (y = 0.05, w = 0.0105, h = 0.0072, k = 1) =>
	`if (fr) { vec2 q = vec2(a - uEye.x * .62, ey - ${f(y)}); q = vec2(q.x * .94 + q.y * .34, q.y * .94 - q.x * .34); ${put(k, `oval(q, vec2(${f(w)}, ${f(h)}))`)} }`;
const stripes = (o, face = 1) =>
	`{ float st = -1.; if (hd) { if (fr) { st = max(cap(vec2(a, ey), vec2(0., .060), vec2(0., .100), .0016, .0060), cap(vec2(a, ey), vec2(uEye.x * .42, .066), vec2(uEye.x * .62, .102), .0016, .0060)); } float sd = smoothstep(.070, .090, a) + smoothstep(-.02, .02, back); vec2 q = vec2(R.y + a * .22, 0.); float s2 = sin((ey + a * .25) * 150.) - .30 - (1. - clamp(sd, 0., 1.)) * 2.; st = max(st, s2 * .006); } else if (armT > .02) st = (sin(armT * 27.) - .25) * .006; else if (legT > 0.) st = (sin(legT * 27.) - .25) * .006; else st = (sin(R.y * 120. + a * 14.) - .25 - (1. - smoothstep(.02, .06, a - R.z * .6)) * 2.) * .006; ${put(2, 'st')} }`;
// the coats
const CO = ['Fur', 'Pale', 'Marks', 'Socks and gloves'];
const OP = {
	sock: ['Socks and gloves', -1, 1, 0],
	cap: ['Darker back', 0, 1, 0.6],
	pale: ['Pale face, off to high', -1, 1, 0],
	sweep: ['Pale edge runs to the throat', 0, 1, 0],
};
const coatOf = (n, opts, glsl) => ({
	n,
	cols: CO,
	opts,
	glsl: (J, o = {}, E) => 'c = uC[0]; ' + glsl(o, J, E),
});
export const COATS_FUR = {
	plain: coatOf('One colour', {}, () => ''),
	snout: coatOf(
		'Pale muzzle only',
		{},
		() => `c = mix(uC[0], uC[1], snout); if (fr) { ${put(1, 'oval(vec2(a, ey + .062), vec2(.046, .030))')} }`,
	),
	pale: coatOf(
		'Pale face and belly',
		OP,
		o => CAP(0, 0, { cap: o.cap ?? 0 }) + PALE(0, o) + ENDS(0.8, 0.76, o),
	),
	shiba: coatOf('Shiba', OP, o => CAP(0.6, 0, o) + PALE(0, o) + DOTS() + ENDS(0.8, 0.74, o)),
	fox: coatOf('Fox', OP, o => CAP(0.35, 0, o) + PALE(0.01, o) + ENDS(0.52, 0.46, o)),
	wolf: coatOf(
		'Wolf',
		OP,
		o =>
			CAP(0.8, 0.012, o) +
			PALE(0.012, o) +
			DOTS(0.056, 0.011, 0.0078) +
			`if (fr) { float br = oval(vec2(a, ey + .010), vec2(.0080 + .0040 * smoothstep(-.010, -.022, ey), .026)); ${shade(2, 'br', 0.42)} }` +
			ENDS(0.72, 0.6, o),
	),
	caracal: coatOf(
		'Caracal',
		OP,
		o =>
			CAP(0.3, -0.012, o) +
			PALE(-0.006, o) +
			`if (fr) { vec2 p = vec2(a, ey); ${put(2, 'max(cap(p, vec2(uEye.x * .36, .0420), vec2(uEye.x * 1.02, .0620), .0030, .0068), cap(p, vec2(uEye.x * 1.02, .0620), vec2(uEye.x * 1.42, .0580), .0068, .0012))')} ${put(2, 'cap(p, vec2(uEye.x * .47, -.010), vec2(uEye.x * .30, -.034), .0024, .0008)')} }` +
			ENDS(0.8, 0.8, o),
	),
	redpanda: coatOf(
		'Red panda',
		OP,
		o =>
			CAP(0.25, 0, o) +
			PALE(-0.004, { belly: 0, pale: o.pale }) +
			DOTS(0.052, 0.015, 0.0095) +
			`if (hd) { ${put(2, 'cap(vec2(a, ey), vec2(uEye.x * 1.16, -.026), vec2(uEye.x * 1.52, -.082), .0150, .0125)')} }` +
			ENDS(0.3, 0.2, o),
	),
	siamese: coatOf(
		'Dark face and paws',
		OP,
		o =>
			`if (hd) { float m = oval(vec2(a, ey + .020), vec2(.066, .056)); if (fr) { ${put(2, 'm')} } }` +
			ENDS(0.5, 0.5, o),
	),
	tiger: coatOf('Tiger', OP, o => PALE(0, o) + stripes(o) + DOTS(0.046, 0.0095, 0.0062) + ENDS(0.9, 0.9, o)),
	leopard: coatOf(
		'Rosettes',
		{ ...OP, size: ['Rosette size', -1, 1, 0], head: ['Marks on the head', 0, 1, 1] },
		o =>
			`{ vec4 w = cell(R * ${f(26 * 2 ** (-(o.size || 0) * 0.7))} + 3.); float bg = 1. - smoothstep(.62, .66, w.y), g = atan(w.w, w.z), br = smoothstep(-.2, .0, sin(g * 2. + w.y * 40.) + .45), ring = mix(.20 - w.x, .075 - abs(w.x - .30), bg); if (${o.head === 0 ? '!hd' : '!fr || ey > .078 || a > .090'}) { ${shade(2, '(.30 - w.x) * bg - (1. - bg)', 0.3)} c = mix(c, uC[2], edge(ring) * mix(1., br, bg)); } }` +
			PALE(0, o) +
			ENDS(1.4, 1.4, o),
	),
	spots: coatOf(
		'Spots',
		{ ...OP, size: ['Spot size', -1, 1, 0], head: ['Marks on the head', 0, 1, 1] },
		o =>
			`{ vec4 w = cell(R * ${f(24 * 2 ** (-(o.size || 0) * 0.8))}); if (${o.head === 0 ? '!hd' : '!fr || ey > .078 || a > .090'}) { ${put(2, '.24 + .08 * w.y - w.x')} } }` +
			PALE(0, o) +
			ENDS(1.4, 1.4, o),
	),
	badger: coatOf(
		'Badger',
		OP,
		o =>
			`if (hd || neckf) c = uC[1]; if (hd) { float s = .0165 + .006 * smoothstep(-.02, .08, ey) - abs(a - uEye.x * mix(.42, .98, smoothstep(-.040, .004, ey))); ${put(2, 'min(s, ey + .040)')} } ` +
			ENDS(0.6, 0.6, o),
	),
	cow: coatOf(
		'Patches',
		{ ...OP, size: ['Patch size', -1, 1, 0] },
		o =>
			`{ float n = blob(R * ${f(17 * 2 ** (-(o.size || 0) * 0.7))} + 11.) - .56; ${put(2, 'n * .05')} } if (fr) { ${put(1, 'oval(vec2(a, ey + .066), vec2(.046, .026))')} } c = mix(c, uC[1], snout);` +
			ENDS(0.9, 0.86, o),
	),
	panda: coatOf(
		'Panda',
		OP,
		o =>
			`if (hd) { vec2 q = vec2(a - uEye.x * 1.04, ey + .004); q = vec2(q.x * .90 + q.y * .43, q.y * .90 - q.x * .43); if (fr) { ${put(2, 'oval(q, vec2(.041, .050))')} } }` +
			`if (!hd) { ${put(2, 'max(armT - .02, legT - .06)')} }` +
			ENDS(1.4, 1.4, o),
	),
	raccoon: coatOf(
		'Raccoon',
		OP,
		o =>
			PALE(0, o) +
			`if (hd) { float b = min(oval(vec2(a - uEye.x * 1.25, ey + .010 + a * .10), vec2(.066, .034)), .030 - back); if (fr) { ${put(1, 'oval(vec2(a - uEye.x * .95, ey - .044), vec2(.044, .016))')} } ${put(2, 'b')} }` +
			ENDS(0.7, 0.6, o),
	),
	bird: coatOf(
		'Bird',
		{ ...OP, mask: ['Pale face', 0, 1, 1] },
		o =>
			((o.mask ?? 1) > 0.3
				? `if (fr) { float m = min(oval(vec2(a - .038, ey + .012), vec2(.058, .066)), .046 - length(vec2(max(0., uEye.z - R.z), (ey + .012) * .66))); ${put(1, 'm')} }`
				: '') +
			CAP(0.35, 0, o) +
			`if (torso) { float b = min(.060 - a, R.z) + (zg(R.x, 30.) - .5) * .006; ${put(1, 'b', 0.8)} } if (!hd) { float row = R.y * 34. + zg(armT > .02 ? R.z : R.x, 26.) * .55; ${shade(2, '(fract(row) - .86) * .02 * step(.02, max(armT, legT < .3 ? 1. : 0.))', 0.35)} ${put(3, `max(legT - ${f(0.34 - (o.sock || 0) * 0.25)} + (zg(atan(ex, R.z), 1.3) - .5) * .06, -1.)`)} }`,
	),
	scales: coatOf(
		'Scales',
		OP,
		o =>
			PALE(0.004, { belly: 0, sweep: o.sweep, pale: o.pale }) +
			`if (torso) { float b = min(.050 - a, R.z); ${put(1, 'b')} ${shade(2, 'min(b, (fract(R.y * 40.) - .88) * .02)', 0.3)} } { vec2 g = hd ? vec2(atan(R.x, back) * 7., ey * 62.) : armT > .02 ? vec2(atan(R.y - uDec.w - .085, R.z) * 1.6, a * 46.) : vec2(atan(ex, R.z) * 1.9, R.y * 46.); float rw = floor(g.y); g.x += mod(rw, 2.) * .5; vec2 q = fract(g) - vec2(.5, 1.); float sc = abs(length(q * vec2(1.7, 1.)) - .80); if (!fr) { ${shade(2, '(.07 - sc) * .02', 0.45)} } }` +
			ENDS(0.86, 0.86, o),
	),
	skunk: coatOf(
		'Skunk stripe',
		OP,
		o =>
			`{ float sw = hd ? .005 + smoothstep(.010, .110, ey) * .034 : .034, st = hd ? ey - .008 : -R.z - .012; ${put(1, 'min(sw - a, st)')} }`,
	),
	gradient: coatOf(
		'Faded paws',
		OP,
		o =>
			PALE(0, o) +
			`if (!hd) c = mix(c, uC[3], smoothstep(${f(0.25 - (o.sock || 0) * 0.2)}, .85, max(armT, legT)));`,
	),
};

// d is positive inside the mark
const P2 = (x, y) => `vec2(${x}, ${y})`;
const eX = v => `uEye.x * ${f(v)}`;
const FM = (n, d) => ({ n, face: 1, d });
const BM = (n, d) => ({ n, d });
export const FURMARKS = {
	brows: FM(
		'Brow streaks',
		(s, k, m) =>
			`cap(vec2(a, ey), ${P2(eX(0.52), f(0.0235 * k + 0.01 * m))}, ${P2(eX(1.34), f(0.0345 * k + 0.01 * m))}, ${f(0.0052 * s * k)}, ${f(0.0014 * s * k)})`,
	),
	forehead: FM(
		'Forehead diamond',
		(s, k, m) => `${f(0.0125 * s * k)} - (a * 1.45 + abs(ey - ${f(0.05 * k ** 0.6 + 0.012 * m)}) * .72)`,
	),
	bars: FM(
		'Forehead bars',
		(s, k, m) =>
			`max(cap(vec2(a, ey), ${P2('0.', f(0.052 + 0.01 * m))}, ${P2('0.', f(0.094 + 0.01 * m))}, ${f(0.0014 * s)}, ${f(0.0056 * s)}), cap(vec2(a, ey), ${P2(eX(0.42), f(0.058 + 0.01 * m))}, ${P2(eX(0.62), f(0.096 + 0.01 * m))}, ${f(0.0014 * s)}, ${f(0.0056 * s)}))`,
	),
	cheeks: FM('Cheek bars', (s, k, m) =>
		[0, 1]
			.map(
				i =>
					`cap(vec2(ex, ey), ${P2(f((0.012 - 0.004 * i) * k), f((-0.026 - 0.0135 * i) * k + 0.01 * m))}, ${P2(f((0.04 - 0.004 * i) * k), f((-0.02 - 0.0175 * i) * k + 0.01 * m))}, ${f(0.0062 * s * k ** 0.6)}, ${f(0.0022 * s)})`,
			)
			.reduce((a, b) => `max(${a}, ${b})`),
	),
	blush: FM(
		'Round cheeks',
		(s, k, m) =>
			`oval(vec2(ex - ${f(0.006 * k)}, ey + ${f(0.03 * k - 0.01 * m)}), ${P2(f(0.0125 * s * k), f(0.009 * s * k))})`,
	),
	tears: FM(
		'Tear lines',
		(s, k) =>
			`cap(vec2(ex, ey), ${P2(f(-0.015 * k), f(-0.008 * k))}, ${k > 1.2 ? P2(f(-0.0135 * k), f(-0.03 * k)) : P2(f(-0.02 * k), f(-0.048 * k))}, ${f(0.0042 * s * k)}, ${f(0.0015 * s * k)})`,
	),
	mask: FM(
		'Eye mask',
		(s, k, m) =>
			`${f(0.0185 * s * k)} - abs(ey + ex * .18 - ${f(0.006 * m)}) - smoothstep(.016, ${f(0.05 * k)}, ex) * ${f(0.021 * s * k)}`,
	),
	lids: FM(
		'Dark eyelids',
		(s, k) =>
			`min(oval(vec2(ex, ey), ${P2(f(0.029 * k * (0.8 + 0.2 * s)), f(0.0275 * k * s))}), ey + ex * .10 - ${f(0.001 * k)})`,
	),
	blaze: FM(
		'Nose blaze',
		(s, k, m) =>
			`min(${f(0.0052 * s)} + ${f(0.0115 * s)} * smoothstep(-.010, .075, ey) - a, min(${f(0.09 + 0.03 * m)} - ey, ey + .058))`,
	),
	chin: FM(
		'Chin patch',
		(s, k, m) => `oval(vec2(a, ey + ${f(0.082 * k ** 0.15 - 0.01 * m)}), ${P2(f(0.03 * s), f(0.022 * s))})`,
	),
	half: FM('Half and half', () => 'R.x + (zg(ey, 22.) - .5) * .006'),
	forearms: BM(
		'Forearm stripes',
		(s, k, m) => `min((sin(armT * ${f(34 / s)}) - .30) * .0060, (armT - ${f(0.52 - 0.2 * m)}) * .1)`,
	),
	arms: BM('Arm stripes', s => `min((sin(armT * ${f(27 / s)}) - .25) * .0060, (armT - .04) * .1)`),
	shins: BM(
		'Lower leg stripes',
		(s, k, m) => `min((sin(legT * ${f(34 / s)}) - .30) * .0060, (legT - ${f(0.52 - 0.2 * m)}) * .1)`,
	),
	gloves: BM(
		'Gloves',
		(s, k, m) =>
			`(armT - ${f(0.8 - 0.28 * m)} + (zg(atan(R.y - uDec.w - .085, R.z), .95) - .5) * ${f(0.07 * s)}) * .1`,
	),
	socks: BM(
		'Socks',
		(s, k, m) => `(legT - ${f(0.72 - 0.28 * m)} + (zg(atan(ex, R.z), .95) - .5) * ${f(0.07 * s)}) * .1`,
	),
	chest: BM(
		'Pale chest',
		(s, k, m) =>
			`torso ? min(${f(0.052 * s)} - a + (zg(R.y + a * .4, 26.) - .5) * .010, min(R.z, R.y - uDec.w + ${f(0.1 - 0.05 * m)})) : -1.`,
	),
	belly: BM(
		'Pale belly',
		(s, k, m) =>
			`torso ? min(oval(vec2(a, R.y - uDec.w + ${f(0.215 - 0.04 * m)}), ${P2(f(0.066 * s), f(0.12 * s))}), R.z) : -1.`,
	),
	back: {
		n: 'Back stripe',
		all: 1,
		d: s => `(hd ? !fr : torso) ? min(${f(0.0125 * s)} - a, hd ? ey : -R.z) : -1.`,
	},
	shoulders: BM(
		'Shoulder spots',
		(s, k, m) =>
			`(armT < ${f(0.42 + 0.15 * m)} && R.y > uDec.w - .075 && a > .055) ? .27 - cell(R * ${f(30 / s)}).x : -1.`,
	),
	hips: BM(
		'Thigh spots',
		(s, k, m) => `(legT > 0. && legT < ${f(0.42 + 0.15 * m)}) ? .27 - cell(R * ${f(30 / s)}).x : -1.`,
	),
};
for (const q of Object.values(FURMARKS)) {
	q.cols = ['Mark'];
	q.c = ['#3a2c2a'];
	q.opts = { size: ['Size', -1, 1, 0], pos: ['Position', -1, 1, 0] };
}
const laidMarks = o =>
	(o.marks || [])
		.slice(0, 3)
		.map((q, i) => {
			const M = FURMARKS[q.s];
			if (!M) return '';
			const d = M.d(2 ** ((q.o?.size || 0) * 0.75), o.markK || 1, q.o?.pos || 0);
			return `${M.all ? '' : M.face ? 'if (fr) ' : 'if (!hd) '}{ float mk = ${d}; c = mix(c, uC[${6 + i}], edge(mk)); }`;
		})
		.join(' ');
export function coat(q, { E, J, form } = {}) {
	const P = COATS_FUR[q.s] || COATS_FUR.plain;
	const o = q.o || {};
	const C = q.c || [];
	const c = i => C[i] || C[0] || '#8a6a4a';
	const k = o.markK || 1;
	const v = (x, y) => `vec2(${f(x * k)}, ${f(y * k)})`;
	const e = 'vec2(ex, ey)';
	const MK =
		{
			ring: put(5, `oval(${e}, ${v(0.03, 0.026)})`),
			patch: put(
				5,
				`oval(vec2(ex * .88 + ey * .47, ey * .88 - ex * .47) - ${v(0.003, -0.004)}, ${v(0.036, 0.028)})`,
			),
			band: put(
				5,
				`${f(0.02 * k)} - abs(ey + ex * .18) - smoothstep(.016, ${f(0.05 * k)}, ex) * ${f(0.021 * k)} - (zg(a, 40.) - .5) * .004 * smoothstep(.03, .06, ex)`,
			),
			tear: put(
				5,
				`cap(${e}, ${v(-0.015, -0.008)}, ${k > 1.2 ? v(-0.0135, -0.03) : v(-0.02, -0.05)}, ${f(0.0042 * k)}, ${f(0.0016 * k)})`,
			),
			wing: put(5, `cap(${e}, ${v(0.012, 0.002)}, ${v(0.042, 0.016)}, ${f(0.007 * k)}, .0004)`),
			brow: put(5, `oval(${e} - ${v(-0.004, 0.031)}, ${v(0.0095, 0.0062)})`),
			stripe: put(5, `cap(${e}, ${v(0, 0.046)}, ${v(0, -0.046)}, .0016, ${f(0.0042 * k)})`),
			dots: [-0.014, 0, 0.014]
				.map((x, i) =>
					put(5, `oval(${e} - ${v(x + 0.004, -0.027 - (i === 1 ? 0.004 : 0))}, ${v(0.0034, 0.0034)})`),
				)
				.join(' '),
		}[o.mark] || '';
	const sk = o.human
		? `if (fr) { c = mix(c, uC[4], edge(oval(vec2(R.x, ey + .026), vec2(${f(0.074 * o.human[1] + 0.004)}, ${f(0.092 * o.human[1] + 0.004)})) + (zg(atan(R.x, ey + .026), 2.6) - .5) * .008)); }`
		: '';
	return {
		dye: [
			c(0),
			c(1),
			c(2),
			c(3),
			o.human?.[0] || c(1),
			o.markC || c(2),
			...[0, 1, 2].map(i => o.marks?.[i]?.c?.[0] || c(2)),
		],
		key:
			'fur' +
			q.s +
			JSON.stringify({ ...o, markC: 0, human: o.human?.[1], marks: o.marks?.map(m => [m.s, m.o]) }),
		fn: FN,
		glsl: `{ ${HEAD(E, J)} if (vMapUv.y > 1.5) snout = edge((vMapUv.y - 2.5) * .1);${o.kit ? ' else snout = 0.;' : ''} ${P.glsl(J, o, E)} if (vMapUv.y > 3.5) c = uC[0]; ${sk} ${laidMarks(o)} ${MK ? `if (fr) { ${MK} }` : ''} ${form ? MOUTH(E) : ''} }`,
	};
}
// A plain curved animal mouth, for forms that ask the coat to draw it
const MOUTH = E =>
	`if (fr) { float my = ${f((E.mouth?.[0] ?? 0) + 0.0035)}, X = a / .0165, yy = my + .0026 * X * X; ${put(3, `min(.00115 - abs(R.y - yy) * .9, .0165 - a)`)} }`;
