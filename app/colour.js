// Colour helpers. People pick one colour per area; its shadow and highlight tones are worked out here
export const HEX = /^#[0-9a-f]{6}$/i;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const hex = c =>
	'#' +
	c
		.map(v =>
			Math.round(Math.min(1, Math.max(0, v)) * 255)
				.toString(16)
				.padStart(2, '0'),
		)
		.join('');
export function hsl(h) {
	const [r, g, b] = rgb(h);
	const a = Math.max(r, g, b);
	const i = Math.min(r, g, b);
	const l = (a + i) / 2;
	const d = a - i;
	if (!d) return [0, 0, l];
	const s = d / (1 - Math.abs(2 * l - 1));
	return [(a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6, s, l];
}
export function from(h, s, l) {
	h = ((h % 1) + 1) % 1;
	s = Math.min(1, Math.max(0, s));
	l = Math.min(1, Math.max(0, l));
	const c = (1 - Math.abs(2 * l - 1)) * s;
	const x = c * (1 - Math.abs(((h * 6) % 2) - 1));
	const m = l - c / 2;
	return hex(
		[
			[c, x, 0],
			[x, c, 0],
			[0, c, x],
			[0, x, c],
			[x, 0, c],
			[c, 0, x],
		][Math.floor(h * 6) % 6].map(v => v + m),
	);
}
const pull = (h, to, k) => {
	let d = to - h;
	if (d > 0.5) d--;
	if (d < -0.5) d++;
	return h + d * k;
};

export function tone(c) {
	const [h, s, l] = hsl(c);
	const g = s < 0.06;
	return [
		from(g ? 0.7 : pull(h, 0.72, 0.1), g ? s + 0.07 : s * 1.04, l * (l > 0.7 ? 0.7 : 0.56)),
		c,
		from(g ? h : pull(h, 0.13, 0.08), s * (l < 0.25 ? 0.8 : 0.95), l + (1 - l) * (0.14 + 0.52 * l)),
	];
}
export const mix = (a, b, t) => {
	const A = rgb(a);
	const B = rgb(b);
	return hex(A.map((v, i) => v + (B[i] - v) * t));
};
export const light = c => {
	const [r, g, b] = rgb(c);
	return r * 0.3 + g * 0.55 + b * 0.15;
};
