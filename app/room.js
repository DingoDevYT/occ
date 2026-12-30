const CSS = `#rgrip{display:none}@media(max-width:799px) and (orientation:portrait){
.roomy #app{grid-template-rows:minmax(0,1fr) 0!important}
.roomy #sheet,.roomy #panel{position:fixed;left:0;right:0;bottom:0;z-index:5;height:46%;border-radius:14px 14px 0 0;transition:transform .18s ease-out}
.roomy #panel #tabs,.roomy #panel #slots,.roomy #grow{display:none!important}
.roomy.folded #sheet,.roomy.folded #panel{height:auto}.roomy.folded .sbody{max-height:none;overflow:hidden}
.roomy.drawing #sheet,.roomy.drawing #panel{transform:translateY(calc(100% - 26px))}
.roomy #rgrip{display:grid;place-items:center;width:100%;min-height:26px;height:26px;padding:0;background:none;touch-action:none}#rgrip i{width:46px;height:5px;border-radius:3px;background:var(--line)}}`;
export function makeRoom({ view, size }) {
	const root = document.documentElement;
	const who = new Set();
	const css = document.createElement('style');
	css.textContent = CSS;
	document.head.append(css);
	let folded = false;
	let timer = 0;
	// the camera frames the head in what is left free above the page, and then holds still
	const lap = () => {
		const f = ['sheet', 'panel'].map(i => document.getElementById(i)).find(e => e && !e.hidden);
		const over = who.size && f && getComputedStyle(f).position === 'fixed';
		view.keep = false;
		view.lap = over ? f.offsetHeight - 12 : 0;
		size();
		clearTimeout(timer);
		if (who.size)
			timer = setTimeout(() => {
				if (who.size) view.keep = true;
			}, 700);
	};
	const room = {
		changed: null,
		get folded() {
			return folded;
		},
		get open() {
			return who.size > 0;
		},
		on(name) {
			who.add(name);
			root.classList.add('roomy');
			lap();
		},
		off(name) {
			if (!who.delete(name) || who.size) return;
			folded = false;
			root.classList.remove('roomy', 'folded', 'drawing');
			clearTimeout(timer);
			view.keep = false;
			view.lap = 0;
			size();
		},
		drawing(v) {
			root.classList.toggle('drawing', !!v && who.size > 0);
		},
		fold(v) {
			if (!who.size) return;
			folded = !!v;
			root.classList.toggle('folded', folded);
			room.changed?.(folded);
			lap();
		},
		grip() {
			const b = document.createElement('button');
			b.id = 'rgrip';
			b.setAttribute('aria-label', 'Make the page smaller or bigger');
			b.append(document.createElement('i'));
			let y = 0;
			b.onpointerdown = e => {
				y = e.clientY;
				try {
					b.setPointerCapture(e.pointerId);
				} catch {}
			};
			b.onpointerup = e => {
				const d = e.clientY - y;
				room.fold(Math.abs(d) < 8 ? !folded : d > 0);
			};
			return b;
		},
	};
	return room;
}
