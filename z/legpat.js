// Patterns on legs: tights (a piece of clothing) and socks (painted on the skin) use the same drawing, so they look the same
import { H } from './avatar.js';
export const LEGPATS = {
	none: 'None',
	argyle: 'Argyle',
	rings: 'Stripes across',
	lines: 'Stripes along',
	dots: 'Dots',
	hearts: 'Hearts',
	stars: 'Stars',
	lace: 'Lace band',
	fishnet: 'Fishnet',
	ladder: 'Ladder seam',
	half: 'Half and half',
};
export const LEGWHERE = { all: 'All over', top: 'Top', ankle: 'Ankle', left: 'Left leg', right: 'Right leg' };
const N = Object.keys(LEGPATS);
const W = Object.keys(LEGWHERE);
const f = v => Number(v).toFixed(4);
const v3 = a => `vec3(${a.map(f).join(', ')})`;
// o: pat, size (-1..1), where
export const legCode = (
	J,
	{ pat = 'none', size = 0, where = 'all', see = 0 } = {},
	{ top, col, skin, mask = '1.' },
) => {
	const h = J[H('L_UpperLeg')];
	const k = J[H('L_LowerLeg')];
	const a = J[H('L_Foot')];
	const leg = h[1] - a[1];
	return `
 { float pn = ${f(N.indexOf(pat))}, wh = ${f(W.indexOf(where))}, S = ${f(leg * 0.042 * 1.75 ** size)}, Y = R.y, sz = ${f(1.55 ** size)}; vec3 lh = ${v3(h)}, lk = ${v3(k)}, la = ${v3(a)};
  vec2 ax = Y > lk.y ? mix(lk.xz, lh.xz, clamp((Y - lk.y) / (lh.y - lk.y), 0., 1.)) : mix(la.xz, lk.xz, clamp((Y - la.y) / (lk.y - la.y), 0., 1.)), d = vec2(abs(R.x) - ax.x, R.z - ax.y); float hs = (Y - la.y) / ${f(leg)}, bu = smoothstep(-.12, .36, hs) * (1. - smoothstep(.36, .60, hs)); d.y = (d.y + ${f(leg * 0.039)} * bu) * (1. - .27 * bu);
  float t = atan(d.x, d.y) / 6.28319, w = max(length(dFdx(R)), length(dFdy(R))) * .62, ci = 6.28319 * max(length(d), .012), n = max(4., floor(${f(leg * 0.46)} / S + .5)), e = max(w / S, w * n / ci), p = 0., T = ${top}; vec2 q = vec2(t * n, Y / S), g = q; g.x += .5 * mod(floor(g.y), 2.); vec2 c1 = fract(g) - .5; float asp = ci / (n * S), es = w / (S * min(1., asp)); c1 *= vec2(max(1., asp), max(1., 1. / asp));
  #define SS(x, y) smoothstep(-(y), (y), (x))
${
	see
		? `  { float fr = 1. - abs(dot(normalize(vWN), normalize(cameraPosition - vW))); c = mix(c, ${skin}, (${mask}) * ${f(see)} * (1. - .80 * fr * fr) * smoothstep(lk.y + (lh.y - lk.y) * ${f(0.74)}, lk.y + (lh.y - lk.y) * ${f(0.7)}, Y)); } // sheer up to the thigh, closed above it
`
		: ''
}  if (pn < .5) p = 0.; else if (pn < 1.5) { vec2 u = abs(fract(vec2(q.x, q.y * .58)) - .5), z = abs(fract(vec2(q.x, q.y * .58) + .5) - .5); p = SS(.47 - u.x - u.y, e); float l = SS(.030 - abs(z.x + z.y - .5), e); p = mix(p, 1. - p, l); }
  else if (pn < 2.5) p = SS(.25 - abs(fract(q.y) - .5), w / S);
  else if (pn < 3.5) p = SS(.24 - abs(fract(q.x) - .5), w * n / ci);
  else if (pn < 4.5) p = SS(.23 - length(c1), es);
  else if (pn < 5.5) { vec2 m = vec2(abs(c1.x), c1.y + .36) * 1.50, b1 = m - vec2(0., 1.), b2 = m - .5 * max(m.x + m.y, 0.); float hd = m.x + m.y > 1. ? length(m - vec2(.25, .75)) - .35355 : sqrt(min(dot(b1, b1), dot(b2, b2))) * sign(m.x - m.y); p = SS(-hd / 1.50, es); }
  else if (pn < 6.5) { float an = atan(c1.x, c1.y), r = length(c1), sk = cos(floor(.5 + an / 1.2566) * 1.2566 - an); an = abs(floor(.5 + an / 1.2566) * 1.2566 - an); vec2 sp = r * vec2(sin(an), cos(an)); p = SS(dot(vec2(.0588, .1809) - sp, normalize(vec2(.2191, .0588))) , es) ; p = max(p, SS(.155 - r, es)); }
  else if (pn < 7.5) { float u = T - Y, B = ${f(leg * 0.052)} * sz, x = fract(q.x) - .5, sc = sqrt(max(0., 1. - 4. * x * x)), mx = x * ci / n; p = SS(B + .42 * S * sc - u, w); p *= 1. - SS(.0034 * sz - length(vec2(mx, u - B - .10 * S)), w); vec2 y2 = vec2((fract(q.x + .5) - .5) * ci / n, u - B * .62); p *= 1. - SS(.0026 * sz - length(y2), w); p *= 1. - SS(.0010 - abs(u - B * .24), w); p *= 1. - SS(.0010 - abs(u - B * .36), w); p *= SS(u, w); }
  else if (pn < 8.5) { vec2 z = vec2(q.x * 2. + q.y * 1.5, q.x * 2. - q.y * 1.5); float e2 = max(w * n * 2. / ci, w * 1.5 / S); p = max(SS(.060 - abs(fract(z.x) - .5), e2), SS(.060 - abs(fract(z.y) - .5), e2)); }
  else if (pn < 9.5) { float x = d.y < 0. ? d.x : 9., ra = .0062 * sz; p = SS(.0011 - abs(abs(x) - ra), w); p = max(p, SS(.0010 - abs(fract(Y / (.0125 * sz)) - .5) * .0125 * sz, w) * SS(ra - abs(x), w)); }
  else p = SS(d.x, w);
  float m = ${mask}; if (pn < 8.6 || pn > 9.4 && pn < 9.6) m *= smoothstep(la.y - .006, la.y + .010, Y); if (pn < 6.6 || pn > 7.4) { if (wh > .5 && wh < 1.5) m *= SS(Y - T + ${f(leg * 0.13)}, w); else if (wh > 1.5 && wh < 2.5) m *= SS(la.y + ${f(leg * 0.16)} - Y, w); } if (wh > 2.5) m *= wh < 3.5 ? step(0., R.x) : step(R.x, 0.);
  if (pn > 7.5 && pn < 8.5) c = mix(c, ${skin}, m * (1. - p)); c = mix(c, ${col}, m * clamp(p, 0., 1.)); }`;
};
// the same patterns as small pictures for the panel: a piece of a leg, in the colours that are worn
export const legPic = (k, c) => {
	const cv = document.createElement('canvas');
	cv.width = cv.height = 144;
	cv.className = 'pic';
	const g = cv.getContext('2d');
	const A = c.c[0];
	const B = c.c[2] || c.c[1];
	const L = [46, 98];
	const X = y => {
		const s = y / 144;
		return [L[0] - 6 + 10 * s + 3 * Math.sin(s * 5), L[1] + 6 - 10 * s - 3 * Math.sin(s * 5)];
	};
	g.beginPath();
	for (let y = 0; y <= 144; y += 6) g.lineTo(X(y)[0], y);
	for (let y = 144; y >= 0; y -= 6) g.lineTo(X(y)[1], y);
	g.closePath();
	g.save();
	g.clip();
	g.fillStyle = k === 'fishnet' ? '#e8c4a8' : A;
	g.fillRect(0, 0, 144, 144);
	g.fillStyle = g.strokeStyle = B;
	g.lineCap = 'round';
	const each = (d, fn) => {
		for (let j = -1; j < 144 / d + 1; j++)
			for (let i = -1; i < 6; i++) fn(38 + (i + (j % 2 ? 0.5 : 0)) * d, j * d + d / 2);
	};
	const path = P => {
		g.beginPath();
		P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
		g.closePath();
		g.fill();
	};
	if (k === 'argyle') {
		for (let j = -1; j < 5; j++)
			for (let i = 0; i < 4; i++) {
				const x = 46 + i * 26;
				const y = j * 44 + 22;
				path([
					[x, y - 21],
					[x + 12, y],
					[x, y + 21],
					[x - 12, y],
				]);
			}
		g.lineWidth = 1.6;
		for (let i = -6; i < 9; i++) {
			g.beginPath();
			g.moveTo(33 + i * 26, 0);
			g.lineTo(33 + i * 26 + 85, 144);
			g.moveTo(33 + i * 26, 0);
			g.lineTo(33 + i * 26 - 85, 144);
			g.stroke();
		}
	}
	if (k === 'rings') for (let i = 0; i < 6; i++) g.fillRect(0, i * 26 + 6, 144, 13);
	if (k === 'lines') for (let i = 0; i < 6; i++) g.fillRect(40 + i * 13, 0, 6, 144);
	if (k === 'dots')
		each(20, (x, y) => {
			g.beginPath();
			g.arc(x, y, 5, 0, 7);
			g.fill();
		});
	if (k === 'hearts')
		each(26, (x, y) => {
			g.beginPath();
			g.moveTo(x, y + 8);
			g.bezierCurveTo(x - 14, y - 2, x - 6, y - 11, x, y - 4);
			g.bezierCurveTo(x + 6, y - 11, x + 14, y - 2, x, y + 8);
			g.fill();
		});
	if (k === 'stars')
		each(26, (x, y) =>
			path(
				Array.from({ length: 10 }, (_, i) => {
					const r = i % 2 ? 3.8 : 9;
					const a = (i * Math.PI) / 5;
					return [x + r * Math.sin(a), y - r * Math.cos(a)];
				}),
			),
		);
	if (k === 'lace') {
		g.fillRect(0, 18, 144, 38);
		for (let i = 0; i < 7; i++) {
			g.beginPath();
			g.arc(40 + i * 11, 56, 6, 0, 7);
			g.fill();
		}
		g.fillStyle = A;
		for (let i = 0; i < 7; i++) {
			g.beginPath();
			g.arc(40 + i * 11, 55, 2, 0, 7);
			g.arc(45.5 + i * 11, 42, 1.6, 0, 7);
			g.fill();
		}
		g.fillRect(0, 26, 144, 1.6);
		g.fillRect(0, 31, 144, 1.6);
		g.fillRect(0, 0, 144, 18);
	}
	if (k === 'fishnet') {
		g.lineWidth = 1.8;
		for (let i = -14; i < 20; i++) {
			g.beginPath();
			g.moveTo(i * 13, 0);
			g.lineTo(i * 13 + 108, 144);
			g.moveTo(i * 13, 0);
			g.lineTo(i * 13 - 108, 144);
			g.stroke();
		}
	}
	if (k === 'ladder') {
		g.lineWidth = 2.4;
		g.beginPath();
		g.moveTo(66, 0);
		g.lineTo(66, 144);
		g.moveTo(78, 0);
		g.lineTo(78, 144);
		for (let y = 6; y < 144; y += 12) {
			g.moveTo(66, y);
			g.lineTo(78, y);
		}
		g.stroke();
	}
	if (k === 'half') g.fillRect(72, 0, 72, 144);
	g.restore();
	return cv;
};
