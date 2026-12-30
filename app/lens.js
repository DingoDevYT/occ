// The magnifier for every tool that is used with a finger: a round picture above the finger shows what is under it
const SIZE = 132;
const SEE = 46;
const clip = (v, a, b) => Math.min(b, Math.max(a, v));
export function makeLens(stage, cvs) {
	const glass = document.createElement('canvas');
	const css = document.createElement('style');
	glass.width = glass.height = SIZE * 2;
	glass.className = 'olens';
	glass.hidden = true;
	glass.setAttribute('aria-hidden', 'true');
	css.textContent = `.olens{position:absolute;left:0;top:0;z-index:6;width:${SIZE}px;height:${SIZE}px;border-radius:50%;box-shadow:0 0 0 3px var(--hot),0 0 0 5px #101116;pointer-events:none}.olens[hidden]{display:none}`;
	document.head.append(css);
	stage.append(glass);
	let p = null;
	return {
		at(x, y) {
			p = [x, y];
		},
		off() {
			p = null;
			glass.hidden = true;
		},
		draw() {
			if (!p) return;
			const r = cvs.getBoundingClientRect();
			const k = cvs.width / r.width;
			const x = p[0] - r.left;
			const y = p[1] - r.top;
			const up = y > SIZE + 46;
			const c = glass.getContext('2d');
			const m = SIZE;
			glass.hidden = false;
			c.clearRect(0, 0, m * 2, m * 2);
			c.drawImage(cvs, (x - SEE) * k, (y - SEE) * k, SEE * 2 * k, SEE * 2 * k, 0, 0, m * 2, m * 2);
			c.lineWidth = 5;
			c.strokeStyle = '#101116';
			c.beginPath();
			c.arc(m, m, 13, 0, 7);
			c.stroke();
			c.lineWidth = 2.5;
			c.strokeStyle = '#fff';
			c.stroke(); // where the finger is
			glass.style.translate = `${clip(up ? x - m / 2 : x > r.width / 2 ? x - m - 58 : x + 58, 6, r.width - m - 6).toFixed(0)}px ${clip(up ? y - m - 40 : y - m / 2, 6, r.height - m - 6).toFixed(0)}px`;
		},
	};
}
