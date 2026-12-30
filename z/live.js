// Lit faces for heads that have none: a dark screen or plate, eyes and a mouth that shine
export const SCREENS = {
	plate: 'Face plate',
	band: 'Visor',
	box: 'Screen',
	round: 'Round',
	twin: 'Two rounds',
	low: 'Lower half',
};
export const EYES = {
	round: 'Round',
	oval: 'Tall',
	box: 'Square',
	bar: 'Upright bars',
	line: 'Flat bars',
	slant: 'Slanted',
	ring: 'Rings',
	lens: 'Lenses',
	cross: 'Crosses',
	arrow: 'Arrows',
	visor: 'One line',
};
export const MOUTHS = {
	line: 'Line',
	bars: 'Sound bars',
	grille: 'Grille',
	zigzag: 'Zigzag',
	box: 'Box',
	dots: 'Dots',
};
const f = v => {
	const s = (+v || 0).toFixed(4);
	return s === '-0.0000' ? '0.0000' : s;
};
export const LIVEFN = `uniform vec4 uLive[2];
float lvBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float lvSeg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
float lvIn(float d) { float w = max(fwidth(d), .0001); return 1. - smoothstep(-w, w, d); }
`;

export function liveGLSL(c, E) {
	const [ss, so = {}] = c.screen || [];
	const [es, eo = {}] = c.eyes || [];
	const [ms, mo = {}] = c.mouth || [];
	const on = s => s && s !== 'none';
	if (!on(ss) && !on(es) && !on(ms)) return '';
	const S = (o, k, q) => 1 + (o[k] || 0) * q;
	const ey = E.y + (eo.high || 0) * 0.045;
	const gap = eo.one ? 0 : 0.042 * E.w * S(eo, 'gap', 0.7);
	const U = 0.0165 * S(eo, 'size', 0.65);
	const my = E.y - 0.072 + (mo.high || 0) * 0.035;
	const M = 0.021 * S(mo, 'size', 0.6);
	const sy = E.y + (so.high || 0) * 0.05;
	let g =
		`{ vec3 lvN = normalize(cross(dFdx(R), dFdy(R))); float lvF = smoothstep(.12, .26, abs(lvN.z)) * step(${f(E.z)}, R.z) * step(uC0, .5); vec2 lvP = vec2(R.x, R.y);`.replace(
			'step(uC0, .5)',
			'(vG < .5 ? 1. : 0.)',
		);
	if (on(ss)) {
		const w = S(so, 'wide', 0.5) * S(so, 'size', 0.35);
		const h = S(so, 'tall', 0.5) * S(so, 'size', 0.35);
		const r = Math.min(1, Math.max(0, 0.5 + (so.round || 0) * 0.5));
		const D = {
			plate: `lvBox(vec2(atan(R.x, R.z - ${f(E.z)}) * .085, lvP.y - ${f(sy - 0.012)}), vec2(${f(0.098 * w)}, ${f(0.088 * h)}), ${f(0.012 + 0.06 * r)})`,
			band: `lvBox(vec2(atan(R.x, R.z - ${f(E.z)}) * .085, lvP.y - ${f(sy)}), vec2(${f(0.112 * w)}, ${f(0.029 * h)}), ${f(0.004 + 0.024 * h * r)})`,
			box: `lvBox(lvP - vec2(0., ${f(sy - 0.022)}), vec2(${f(0.078 * w * E.w)}, ${f(0.066 * h)}), ${f(0.004 + 0.045 * r)})`,
			round: `(length((lvP - vec2(0., ${f(sy - 0.02)})) / vec2(${f(w * E.w)}, ${f(h)})) - .0760)`,
			twin: `(length((vec2(abs(lvP.x), lvP.y) - vec2(${f(0.042 * E.w)}, ${f(sy)})) / vec2(${f(w)}, ${f(h)})) - .0330)`,
			low: `max(lvP.y - ${f(sy - 0.034)} + .35 * abs(lvP.x) * ${f(r)}, lvBox(vec2(atan(R.x, R.z - ${f(E.z)}) * .085, lvP.y - ${f(sy - 0.08)}), vec2(${f(0.1 * w)}, ${f(0.07 * h)}), .02))`,
		}[ss];
		g += ` { float d = ${D}, front = ${/plate|band|low/.test(ss) ? `step(${f(E.z - 0.02)}, R.z) * (vG < .5 ? 1. : 0.)` : 'lvF'}, a = lvIn(d) * front, rim = lvIn(abs(d + ${f(0.0022 * S(so, 'rim', 0.9))}) - ${f(0.0022 * S(so, 'rim', 0.9))}) * front; c = mix(c, uC[2]${so.lines ? ' * (.86 + .22 * step(.5, fract(R.y * 260.)))' : ''}, a); gl = mix(gl, .85, a); c = mix(c, uC[3], rim); }`;
	}
	const lamp = (col, k) =>
		` c = mix(mix(c, ${col}, min(hal * 1.5, .5)), ${col}, a); gl *= 1. - a; em = max(em, a * ${k});`;
	if (on(es)) {
		const still = !!eo.still;
		const one = !!eo.one;
		const V = es === 'visor';
		const wx = S(eo, 'wide', 0.6);
		const wy = S(eo, 'tall', 0.6);
		const t = (eo.tilt || 0) * 0.6;
		g += ` { vec4 L = ${still ? 'vec4(0.)' : 'uLive[0]'}; vec2 G = ${still ? 'vec2(0.)' : 'uLive[1].zw'}, p = lvP - vec2(0., ${f(ey)}) - G; float s = p.x < 0. ? -1. : 1.; ${one || V ? 's = 1.; vec2 q = p;' : `vec2 q = vec2(abs(p.x) - ${f(gap)}, p.y);`} q = mat2(${f(Math.cos(t))}, ${f(-Math.sin(t))}, ${f(Math.sin(t))}, ${f(Math.cos(t))}) * q; q /= ${f(U)} * (1. + .16 * max(-L.z, 0.)); float shut = ${one || V ? 'max(L.x, L.y)' : 's > 0. ? L.x : L.y'}, joy = clamp(L.z, 0., 1.), ang = max(L.w, 0.), sad = max(-L.w, 0.); vec2 e = q / vec2(${f(wx)}, ${f(wy)}); vec2 b = vec2(e.x, e.y / max(1. - shut, .10)); float d, mid = 9.;`;
		g += {
			round: ' d = length(b) - 1.;',
			oval: ' d = length(b * vec2(1.45, .86)) - 1.;',
			box: ' d = lvBox(b, vec2(.88), .22);',
			bar: ' d = lvBox(b, vec2(.40, 1.12), .40);',
			line: ' d = lvBox(b, vec2(1.25, .30), .30);',
			slant: ' d = max(lvBox(b, vec2(1.15, .62), .20), (b.y - .30 * b.x - .22) * .95);',
			ring: ' d = abs(length(b) - .80) - .22;',
			lens: ' d = min(abs(length(b) - .98) - .10, length(b) - .55); mid = length(b) - .24;',
			cross: ' d = min(lvSeg(b, vec2(-.68), vec2(.68)), lvSeg(b, vec2(-.68, .68), vec2(.68, -.68))) - .22;',
			arrow:
				' d = min(lvSeg(b, vec2(.55, .70), vec2(-.45, 0.)), lvSeg(b, vec2(.55, -.70), vec2(-.45, 0.))) - .22;',
			visor: ` b.y -= joy * .10 * b.x * b.x * -1.; d = lvBox(b, vec2(${f(gap / U / wx + 1.2)}, .34), .34);`,
		}[es];
		if (!V)
			g += ` { vec2 h = e - vec2(0., -.72); float ar = abs(length(h) - 1.02) - .20; ar = max(ar, -.55 * h.y + .84 * abs(h.x) - .30); d = mix(d, ar, smoothstep(.15, .75, joy)); } d = max(d, (e.y - mix(3., .24, min(ang, 1.)) - .72 * ang * e.x) * .82); d = max(d, (e.y - mix(3., .34, min(sad, 1.)) + .62 * sad * e.x) * .85);`;
		else g += ' d = max(d, (b.y - mix(3., .10, min(ang, 1.)) - .12 * ang * abs(b.x)) * .9);';
		const k = f(0.55 + (0.85 * (1 + (eo.glow || 0))) / 1);
		g += ` float a = lvIn(d) * lvF, hal = exp(-max(d, 0.) * 2.6) * ${f(0.1 + 0.1 * (eo.glow || 0))} * lvF; vec3 lc = mix(uC[4], uC[5], lvIn(${/lens/.test(es) ? 'mid' : 'd + .52'}) * ${/lens/.test(es) ? '1.' : f(0.75)});${lamp('lc', k)} }`;
	}
	if (on(ms)) {
		const w = S(mo, 'wide', 0.6);
		g += ` { vec2 p = (lvP - vec2(0., ${f(my)})) / ${f(M)}; p.x /= ${f(w)}; float open = ${mo.still ? '0.' : 'clamp(uLive[1].x, 0., 1.)'}, sm = ${mo.still ? '.25' : 'clamp(uLive[1].y + .22, -1., 1.)'}, d;`;
		g += {
			line: ' float cy = sm * .42 * (p.x * p.x - .5), t = max(0., 1. - p.x * p.x / 1.3); d = max(abs(p.y - cy + open * .30 * t) - .13 - open * .52 * sqrt(t), abs(p.x) - 1.14);',
			bars: ' float i = floor(p.x / .32 + .5), x = p.x - i * .32, hgt = .12 + (.12 + .80 * open) * abs(sin(i * 2.4 + uTime * (4. + 7. * step(.05, open)))) * (1. - .09 * abs(i)); d = max(lvBox(vec2(x, p.y), vec2(.10, hgt), .09), abs(i) - 3.5);',
			grille:
				' float i = floor(p.x / .34 + .5), x = p.x - i * .34; d = max(lvBox(vec2(x, p.y), vec2(.085, .46 - .035 * abs(i)), .08), abs(i) - 3.5);',
			zigzag:
				' float t = abs(fract(p.x * 1.5 + .5) - .5) * 2.; d = max(abs(p.y - (t - .5) * (.42 + open * .5)) * .62 - .085, abs(p.x) - 1.3);',
			box: ' float o = lvBox(p, vec2(1.1, .34 + open * .35), .20); d = mix(abs(o + .09) - .09, o, smoothstep(.08, .3, open));',
			dots: ' float i = clamp(floor(p.x / .7 + .5), -1., 1.); d = length(vec2(p.x - i * .7, p.y - open * .35 * sin(uTime * 9. - i * 1.3))) - .19;',
		}[ms];
		g += ` float a = lvIn(d) * lvF, hal = exp(-max(d, 0.) * 2.6) * ${f(0.08 + 0.08 * (mo.glow || 0))} * lvF;${lamp('uC[6]', f(0.55 + 0.7 * (1 + (mo.glow || 0))))} }`;
	}
	return g + ' }';
}
