// Whole-face expressions
const { min, max, abs, sin, PI } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
// w: face shapes (names of the base model, plus side_* made below)
export const EXPRESSIONS = {
	neutral: { n: 'Neutral', w: {} },
	happy: { n: 'Happy', w: { brw_joy: 0.55, eye_fun: 0.3, mth_fun: 0.85 }, blush: 0.3, shine: 0.5 },
	laugh: { n: 'Laughing', w: { brw_joy: 0.85, eye_joy: 1, mth_joy: 0.9 }, blush: 0.45, shut: 1 },
	smirk: { n: 'Smirk', w: { side_smile: 1, side_brow: 0.6, brw_angry: 0.12, eye_fun: 0.3, eye_angry: 0.1 } },
	determined: { n: 'Determined', w: { brw_angry: 0.72, eye_angry: 0.38, mth_fun: 0.28 }, shine: 0.35 },
	angry: { n: 'Angry', w: { brw_angry: 1.18, eye_angry: 0.9, mth_down: 1 }, blush: 0.18 },
	sad: { n: 'Sad', w: { brw_sorrow: 0.9, eye_sorrow: 0.55, mth_down: 0.5 }, shine: 0.7 },
	cry: {
		n: 'Crying',
		w: { brw_sorrow: 1, eye_sorrow: 0.85, mth_down: 0.55, mth_a: 0.16 },
		blush: 0.55,
		tears: 1,
		shine: 1,
	},
	surprised: { n: 'Surprised', w: { brw_surprised: 0.8, eye_spread: 0.32, mth_o: 0.8 }, shine: 0.3 },
	shy: {
		n: 'Shy',
		w: { brw_sorrow: 0.55, eye_fun: 0.24, eye_sorrow: 0.14, mth_fun: 0.36 },
		blush: 1,
		shine: 0.6,
	},
	sleepy: { n: 'Sleepy', w: { brw_sorrow: 0.3, eye_sorrow: 1, mth_neutral: 0.2 } },
	confused: {
		n: 'Confused',
		w: { side_brow: 1.2, brw_sorrow: 0.34, brw_angry: 0.1, mth_down: 0.42, side_smile: -0.4 },
	},
	wink: {
		n: 'Wink',
		w: { eye_joy_l: 1, brw_joy: 0.55, eye_fun: 0.15, mth_fun: 0.85, side_smile: 0.25 },
		blush: 0.35,
		shine: 0.5,
	},
	love: { n: 'Adoring', w: { brw_joy: 0.6, eye_fun: 0.18, mth_fun: 0.9 }, blush: 0.85, shine: 1 },
	scared: { n: 'Scared', w: { brw_sorrow: 1, eye_spread: 0.2, mth_down: 0.5 }, shine: 0.5 },
	proud: { n: 'Proud', w: { brw_joy: 0.35, eye_joy: 1, mth_fun: 0.75 }, blush: 0.15, shut: 1 },
	yawn: { n: 'Yawning', w: { brw_sorrow: 0.55, eye_close: 1, mth_a: 0.85 }, shine: 0.3, shut: 1 },
	pout: { n: 'Pouting', w: { brw_angry: 0.42, eye_angry: 0.1, mth_down: 0.55, mth_u: 0.1 }, blush: 0.25 },
	embarrassed: {
		n: 'Embarrassed',
		w: { brw_sorrow: 0.85, eye_sorrow: 0.4, mth_down: 0.28 },
		blush: 1,
		shine: 0.7,
	},
	focus: { n: 'Focused', w: { brw_angry: 0.36, eye_angry: 0.12, mth_neutral: 0.2 } },
	relieved: { n: 'Relieved', w: { brw_sorrow: 0.36, eye_fun: 0.26, mth_fun: 0.55 }, blush: 0.2, shine: 0.3 },
	asleep: { n: 'Asleep', w: { eye_close: 1, brw_joy: 0.1, mth_neutral: 0.12 }, shut: 1 },
	dizzy: { n: 'Dizzy', w: { brw_sorrow: 0.8, eye_close: 1, mth_neutral: 0.35, side_smile: -0.2 }, shut: 1 },
};
// Lopsided shapes, cut from the base model's even ones: half a smile, one raised brow
export const SIDES = { side_smile: ['mth_fun', 1, 0.012], side_brow: ['brw_surprised', 1, 0.006] };
export function addSides(list, names) {
	const ix = Object.fromEntries(names.map((n, i) => [n.replace(/^.*Fcl_/, '').toLowerCase(), i]));
	const more = Object.keys(SIDES);
	for (const p of list) {
		if (!p.morphs?.length || p.morphs.length !== names.length) continue;
		const R = p.rest;
		p.morphs = [
			...p.morphs,
			...more.map(k => {
				const [src, g, soft] = SIDES[k];
				const d = p.morphs[ix[src]];
				let any = false;
				for (let i = 0; i < d.length && !any; i++) any = d[i] !== 0;
				if (!any) return d;
				const o = new Float32Array(d.length);
				for (let i = 0; i < p.n; i++) {
					const t = clamp((R[i * 3] + soft) / (soft * 2));
					const m = t * t * (3 - 2 * t) * g;
					for (let c = 0; c < 3; c++) o[i * 3 + c] = d[i * 3 + c] * m;
				}
				return o;
			}),
		];
	}
	return more;
}
const group = k => (k.startsWith('brw') || k === 'side_brow' ? 0 : k.startsWith('eye') ? 1 : 2);
const PACE = [1.35, 1.05, 0.85];
const VOWEL = /^mth_[aiueo]$/;
const FX = ['blush', 'tears', 'shine'];
// The layer itself
export class Face {
	constructor() {
		this.x = {};
		this.v = {};
		this.to = {};
		this.on = [0, 0];
		this.want = 0;
		this.fx = [0, 0, 0];
		this.fv = [0, 0, 0];
		this.fxTo = [0, 0, 0];
		this.secs = 0.2;
		this.name = null;
		this.amt = 0;
		this.bl = 0;
		this.shut = false;
	}
	// quick in, slower out unless told otherwise
	set(e, amount = 1, secs) {
		const E = typeof e === 'string' ? EXPRESSIONS[e] : e && (e.w ? e : { w: e });
		const plain = !E || e === 'neutral';
		const name = plain ? null : typeof e === 'string' ? e : 'own';
		if (name && name !== 'own' && name === this.name && amount === this.amt) return;
		const t = {};
		if (!plain) for (const k in E.w) t[k] = E.w[k] * amount;
		this.secs = max(0.04, secs ?? (plain ? 0.28 : 0.12));
		// a big change of face passes through one quick soft blink, as people do
		if (name && name !== this.name) {
			let d = 0;
			for (const k of new Set([...Object.keys(t), ...Object.keys(this.to)]))
				if (group(k) < 2) d += abs((t[k] || 0) - (this.to[k] || 0));
			if (d > 0.9 && !E.shut && !this.shut && !t.eye_joy_l && this.secs > 0.07) this.bl = 1;
		}
		this.want = plain ? 0 : clamp(amount);
		this.shut = !plain && !!E.shut;
		this.name = name;
		this.amt = amount;
		this.to = t;
		this.fxTo = FX.map(k => (plain ? 0 : (E[k] || 0) * amount));
	}
	get idle() {
		return !this.name && this.on[0] < 0.004 && abs(this.on[1]) < 0.02 && this.fx.every(v => v < 0.004);
	}
	// base: what the character's own face asks for. Returns the weights to show
	mix(base, dt) {
		const h = min(dt, 0.05);
		const w0 = 5.2 / this.secs;
		const n = max(1, Math.ceil((w0 * 1.35 * h) / 0.35));
		const e = h / n;
		const s = (x, v, to, w) => {
			const nv = v + (w * w * (to - x) - 2 * w * v) * e;
			return [x + nv * e, nv];
		};
		const keys = new Set([...Object.keys(this.to), ...Object.keys(this.x)]);
		for (let q = 0; q < n; q++) {
			for (const k of keys) {
				const [a, b] = s(this.x[k] || 0, this.v[k] || 0, this.to[k] || 0, w0 * PACE[group(k)]);
				this.x[k] = a;
				this.v[k] = b;
			}
			this.on = s(this.on[0], this.on[1], this.want, w0);
			for (let i = 0; i < 3; i++)
				[this.fx[i], this.fv[i]] = s(this.fx[i], this.fv[i], this.fxTo[i], w0 * 0.45);
		}
		for (const k in this.x)
			if (!this.to[k] && abs(this.x[k]) < 0.002 && abs(this.v[k]) < 0.02) {
				delete this.x[k];
				delete this.v[k];
			}
		if (this.bl > 0) this.bl = max(0, this.bl - dt / 0.17);
		const c = clamp(this.on[0]);
		const out = {};
		let vow = 0;
		for (const k in base)
			if (VOWEL.test(k)) {
				vow += base[k];
				out[k] = base[k];
			} else out[k] = k.startsWith('eye_close') ? base[k] : base[k] * (1 - c);
		const joy = clamp(this.x.eye_joy || 0);
		const talk = 1 - 0.6 * min(1, vow);
		for (const k in this.x) {
			const v = this.x[k];
			if (k === 'eye_close') out[k] = (out[k] || 0) + clamp(v) * (1 - (out[k] || 0));
			else out[k] = (out[k] || 0) + v * (group(k) === 2 ? talk : 1);
		}
		let shut = clamp((out.eye_close || 0) * (1 - joy) + sin(this.bl * PI) * 0.9 * (1 - joy));
		if (this.x.eye_joy_l > 0.01) {
			out.eye_close_r = max(out.eye_close_r || 0, shut);
			shut = 0;
		}
		out.eye_close = shut; // a wink blinks with the other eye only
		if (shut > 0)
			for (const k of ['eye_spread', 'eye_surprised', 'eye_fun', 'eye_sorrow', 'eye_angry'])
				if (out[k]) out[k] *= 1 - shut * 0.85;
		return out;
	}
}
// The key in force at time t. A looping timeline wraps from its last key back to its first
export const trackAt = (track, t, length = 0, loops = true) => {
	if (!track?.length) return null;
	if (length && loops) t = ((t % length) + length) % length;
	let q = null;
	for (const k of track) if (k[0] <= t + 1e-4) q = k;
	return q || (loops ? track[track.length - 1] : track[0]);
};
