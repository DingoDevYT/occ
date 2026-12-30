// Walk around as the character
import * as THREE from 'three';
import { H } from '../z/avatar.js';
import { G, material, headU } from '../z/shade.js';
import { Life, clipsOf } from '../z/life.js';
import { travelled, match } from '../z/footwork.js';
import { LAUNCH } from '../z/actions.js';
import { make, tallness } from './config.js';
import { lights, drop } from './app.js';
const { sin, cos, abs, min, max, hypot, atan2, exp, PI } = Math;
const V3 = THREE.Vector3;
const wrap = a => atan2(sin(a), cos(a));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const HOME = /^jump-land(?!.*-run$)/;
const beat = c => c.duration / (c.userData.cycles || 1);
const ease = (a, b, r, dt) => a + (b - a) * (1 - exp(-dt * r));
const EMOTES = ['greeting', 'dance-arm-pump', 'cheer-two-arms', 'dab', 'dance-charleston', 'salute'];
const GRAV = 12.5;
const HOP = 4.5;
// Boxes to jump on: [x, z, width, depth, height, colour]
const BOX = [
	[-3, -2.6, 2.4, 2.4, 0.42, '#ff5a3c'],
	[-4.6, -4.4, 2.2, 2.2, 0.85, '#ffd21f'],
	[-2.6, -5.6, 2.2, 2, 1.28, '#7a5cff'],
	[3.4, -3.4, 3, 2.6, 0.42, '#3ce0d0'],
	[4.4, -5, 2, 2, 0.85, '#ff4fa8'],
	[4.6, 2.6, 1.6, 1.6, 0.6, '#d9ff3a'],
	[-4.8, 2.8, 2, 2, 0.5, '#3a8fff'],
];
const R0 = 9;
const rest = g => {
	g.setAttribute('aRest', g.attributes.position.clone());
	return g;
};
export class Roam {
	static async make(cfg, st, R) {
		const r = new Roam();
		await r.init(cfg, st, R);
		return r;
	}
	async init(cfg, st) {
		this.cfg = cfg;
		this.scene = new THREE.Scene();
		this.cam = new THREE.PerspectiveCamera(38, 1, 0.2, 60);
		this.sun = lights(this.scene);
		this.keys = {};
		this.stick = { x: 0, y: 0 };
		this.yaw = 0;
		this.pitch = 0.24;
		this.dist = 3.9;
		this.p = new V3(0, 0, 1.5);
		this.vy = 0;
		this.face = 0;
		this.hu = headU();
		st.back('#1b2140', '#4a5cc0', '#d9ff3a');
		const floor = new THREE.Mesh(
			rest(new THREE.CylinderGeometry(R0, R0 * 0.94, 0.5, 72)),
			material(
				{
					kind: 'cloth',
					key: 'floor',
					dye: ['#2a2f45', '#3a4160', '#d9ff3a'],
					dyeing: false,
					shade: '#8f8cc0',
					design:
						'vec2 q = abs(fract(R.xz * .5) - .5); float ln = max(band(q.x, .006), band(q.y, .006)); float ch = step(.5, fract((floor(R.x * .5) + floor(R.z * .5)) * .5)); c = mix(uC[0], uC[1], ch); c = mix(c, uC[1] * 1.5, ln * .6); c = mix(c, uC[2], band(length(R.xz) - 8.6, .05)); c = mix(c, uC[0] * .6, step(R.y, .24));',
				},
				this.hu,
			),
		);
		floor.position.y = -0.25;
		floor.receiveShadow = true;
		this.scene.add(floor);
		for (const [x, z, w, d, h, c] of BOX) {
			const m = new THREE.Mesh(
				rest(new THREE.BoxGeometry(w, h, d)),
				material(
					{
						kind: 'cloth',
						key: 'box' + w + '_' + h + '_' + d,
						dye: [c, c, '#ffffff'],
						dyeing: false,
						design: `vec3 e = abs(R) - vec3(${(w / 2).toFixed(3)}, ${(h / 2).toFixed(3)}, ${(d / 2).toFixed(3)}); float t = max(max(min(e.x, e.y), min(e.y, e.z)), min(e.x, e.z)); c = mix(uC[0], uC[2], aa(t + .035)); c = mix(c, uC[0] * .5, step(R.y, ${(h / 2 - 0.002).toFixed(3)}) * step(.5, fract((R.x + R.y + R.z) * 3.)) * step(R.y, ${(-h / 2 + 0.1).toFixed(3)}));`,
					},
					this.hu,
				),
			);
			m.position.set(x, h / 2, z);
			m.castShadow = m.receiveShadow = true;
			m.material.transparent = true;
			m.material.depthWrite = true;
			this.scene.add(m);
			(this.boxes ||= []).push({ m, a: [x - w / 2, 0, z - d / 2], b: [x + w / 2, h, z + d / 2], o: 1 });
		}
		this.h = await make(cfg);
		this.h.cam = this.cam;
		this.k = tallness(cfg);
		this.h.group.scale.setScalar(this.k);
		this.scene.add(this.h.group);
		this.life = new Life(this.h, cfg.persona);
		for (const s in cfg.hands || {}) this.life.hold?.(s, cfg.hands[s]);
		const P = this.life.p;
		this.walk = P.walk[0];
		this.run = P.run[0];
		const R2 = this.run;
		const W = this.walk;
		for (const c of [
			...clipsOf(cfg.persona).slice(0, 3),
			W,
			R2,
			'start-' + W,
			'start-' + R2,
			`stop-${W}-l`,
			`stop-${W}-r`,
			`stop-${R2}-l`,
			`stop-${R2}-r`,
			...['turn-l', 'turn-r', 'turn-back', 'jump-start', 'jump-air', 'jump-land'].map(n => this.mine(n)),
			'about-' + R2,
			this.landing(),
			'dodge',
			'dodge-back',
			'kick-spin',
		])
			await this.h.clip(c).catch(() => {});
		await this.life.go('idle', { fade: 0 });
		this.head = this.h.av.J[H('C_Head')][1] * this.k;
		this.look = this.p.clone();
		this.lookV = new V3();
		this.e = 0;
		this.st = 'idle';
		this.pace = 0;
		this.spin = 0;
		this.lean = 0;
		this.stuck = 0;
		this.fov = 38;
		this.quiet = 9;
		this.flight = new V3();
		this.life.root = { d: [0, 0, 0], e: [0, 0, 0], steer: 0, bank: 0 };
		// a button for the dodge, next to the ones the page already has, and Shift on a keyboard
		const b = document.getElementById('btns');
		if (b) {
			this.btn = Object.assign(document.createElement('button'), { id: 'dash', textContent: 'Dodge' });
			this.btn.onpointerdown = () => this.dodge();
			b.prepend(this.btn);
		}
		this.onkey = e => {
			if (/^Shift/.test(e.code) && !e.repeat) this.dodge();
		};
		addEventListener('keydown', this.onkey);
	}
	mine(n) {
		return /^(turn-(l|r|back)|jump-(start|air|land))$/.test(n) ? n + this.run.replace(/^run/, '') : n;
	} /* turns and jumps in this character's own way */
	landing() {
		return 'jump-land' + this.run.replace(/^run/, '') + '-run';
	}
	zoom(k) {
		this.dist = min(7, max(2, this.dist * k));
	}
	turn(dx, dy) {
		this.yaw -= dx * 0.006;
		this.pitch = min(1.1, max(-0.05, this.pitch + dy * 0.005));
		this.quiet = 0;
	}
	ground(x, z, y) {
		let h = hypot(x, z) < R0 ? 0 : -99;
		for (const [bx, bz, w, d, t] of BOX)
			if (abs(x - bx) < w / 2 + 0.08 && abs(z - bz) < d / 2 + 0.08 && y > t - 0.16) h = max(h, t);
		return h;
	}
	wall(x, z, y) {
		return BOX.some(
			([bx, bz, w, d, t]) => abs(x - bx) < w / 2 + 0.2 && abs(z - bz) < d / 2 + 0.2 && y < t - 0.16,
		);
	}
	// is there room to take a step that way?
	free(a) {
		const p = this.p;
		const x = p.x + sin(a) * 0.35;
		const z = p.z + cos(a) * 0.35;
		return !this.wall(x, z, p.y) && hypot(x, z) < max(R0 - 0.5, hypot(p.x, p.z));
	}
	// where the stick points in the world, and how far it is pushed
	input() {
		const K = this.keys;
		const s = this.stick;
		const x = s.x + (K.right ? 1 : 0) - (K.left ? 1 : 0);
		const y = s.y + (K.down ? 1 : 0) - (K.up ? 1 : 0);
		const m = min(1, hypot(x, y));
		return { m: m > 0.14 ? m : 0, an: atan2(x, y) + this.yaw };
	}
	// what to play
	play(st, clip, o = {}) {
		clip = this.mine(clip);
		this.st = st;
		this.t = 0;
		this.next = clip;
		return this.life.play(clip, { loop: false, fade: 0.08, ...o, direct: 1 }).then(d => {
			if (o.hold) this.life.after = null;
			return d;
		});
	}
	go(kind, o) {
		this.next = null;
		this.st = kind === 'idle' ? 'stop' : 'gait';
		this.t = 0;
		this.kind = kind;
		return this.life.go(kind, o);
	}
	begin(kind) {
		this.life.mode = 'idle';
		return this.go(kind);
	} // with a proper first step
	jump() {
		if (/jump|air/.test(this.st) || (this.st === 'act' && this.t < 0.75)) return;
		const fast = this.pace > 1.6;
		this.flight.set(sin(this.face), 0, cos(this.face)).multiplyScalar(this.pace);
		if (fast) this.leave(HOP);
		else {
			this.play('jump', 'jump-start', { hold: 1, speed: 1.2 });
			this.pace = 0;
		}
	}
	leave(v) {
		this.vy = v;
		this.st = 'air';
		this.t = 0;
		this.life.root.d = [0, 0, 0];
		this.play('air', 'jump-air', { hold: 1, fade: 0.12 });
	}
	kick() {
		if (/jump|air/.test(this.st) || (this.st === 'act' && this.t < 0.7)) return;
		this.cut = 0.92;
		this.play('act', 'kick-spin', { fade: 0.1 });
	}
	dodge() {
		if (/jump|air/.test(this.st) || (this.st === 'act' && this.t < 0.42)) return;
		const { m, an } = this.input();
		this.quick = m ? an : null;
		this.cut = m ? 0.37 : 0.5;
		this.dash = !!m;
		this.play('act', m ? 'dodge' : 'dodge-back', { fade: 0.06, speed: 1.12 });
	}
	emote() {
		if (/jump|air/.test(this.st)) return;
		const n = EMOTES[this.e++ % EMOTES.length];
		this.play('emote', n, { fade: 0.2, loop: undefined, then: 'idle' });
	}
	think(dt) {
		const { m, an } = this.input();
		const L = this.life;
		const off = wrap(an - this.face);
		const a = L.a;
		const frac = a ? a.time / L.dur : 1;
		this.t += dt;
		if (this.next) {
			if (L.name === this.next || this.t > 0.4) this.next = null;
			else return;
		}
		const kind = m > (this.kind === 'run' ? 0.56 : 0.66) ? 'run' : 'walk';
		const done = (!L.loop && frac > 0.995) || (L.loop && this.st !== 'gait');
		switch (this.st) {
			case 'idle':
			case 'emote':
				if (m) {
					if (abs(off) < 0.95 && !this.free(an)) {
						this.st = L.mode === 'idle' ? 'idle' : this.st;
						break;
					}
					if (abs(off) > 0.95) {
						const back = abs(off) > 2.2;
						const n = back ? 'turn-back' : off > 0 ? 'turn-l' : 'turn-r';
						this.about = off / { 'turn-back': PI, 'turn-l': PI / 2, 'turn-r': -PI / 2 }[n];
						this.play('turn', n, { speed: back ? 1.75 : 1.6, fade: 0.1 });
					} else this.begin(kind);
				} else if (this.st === 'emote' && L.mode === 'idle') this.st = 'idle';
				break;
			case 'turn':
				if (m && frac > 0.57 && this.free(an)) this.begin(kind);
				else if (done) this.st = 'idle';
				break;
			case 'gait':
				if (!m || this.stuck > 0.25) {
					this.go('idle');
					break;
				}
				if (L.passing) {
					if (kind !== this.kind && frac > 0.5) {
						this.kind = kind;
						L.after = { go: kind };
					}
					break;
				}
				if (abs(off) > 2.35 && this.kind === 'run' && this.pace > 2) {
					this.swing(off);
					break;
				}
				if (abs(off) > 2.35 && this.kind === 'walk') {
					this.about = off / PI;
					this.play('turn', 'turn-back', { speed: 1.75, fade: 0.14 });
					break;
				}
				if (kind !== this.kind) {
					const u = (frac * (L.U?.cycles || 1)) % 1;
					if (kind === 'walk' && (u * 2) % 1 > 0.56) break;
					/* in the air: land first */ const to = this.h.clips[kind === 'run' ? this.run : this.walk];
					Promise.resolve(to).then(c =>
						this.go(kind, { time: match(L.name, kind, u) * beat(c), fade: 0.26 }),
					);
					this.kind = kind;
				}
				break;
			case 'about':
				if (done || (!L.loop && frac > 0.97)) {
					const d = this.half;
					this.st = 'gait';
					this.kind = 'run';
					Promise.resolve(this.h.clips[this.run]).then(c =>
						L.go('run', { direct: 1, fade: 0.08, time: d * beat(c) }),
					);
				}
				break;
			case 'stop':
				if (m && !L.due) {
					if (abs(off) > 2.2) {
						this.about = off / PI;
						this.play('turn', 'turn-back', { speed: 1.75, fade: 0.16 });
					} else if (this.free(an)) this.begin(kind);
				} else if (m && L.due) {
					L.go(this.was);
					this.st = 'gait';
					this.kind = this.was;
				} else if (L.mode === 'idle' && L.loop) this.st = 'idle';
				break;
			case 'land':
				if (m && this.t > 0.16 && HOME.test(L.name)) this.begin(kind);
				else if (!HOME.test(L.name) && frac > 0.985) {
					this.st = 'gait';
					this.kind = 'run';
					Promise.resolve(this.h.clips[this.run]).then(c =>
						L.go('run', { direct: 1, fade: 0.06, time: 0.5 * beat(c) }),
					);
				} else if (done) this.st = 'idle';
				break;
			case 'act':
				if (m && this.t > this.cut) {
					if (this.dash) {
						this.st = 'gait';
						this.kind = 'run';
						Promise.resolve(this.h.clips[this.run]).then(c =>
							L.go('run', { direct: 1, fade: 0.18, time: 0.5 * beat(c) }),
						);
					} else this.begin(kind);
					this.dash = false;
				} else if (done) this.st = 'idle';
		}
		if (this.st === 'gait') this.was = this.kind;
	}
	// round and back at a run, on the foot that has just landed
	swing(off) {
		const L = this.life;
		const one = L.dur / (L.U?.cycles || 1);
		const u = (L.a.time / one) % 1;
		const h = (u * 2) % 1;
		if (h > 0.3 && h < 0.95) return;
		const right = u >= 0.25 && u < 0.75;
		this.half = right ? 0 : 0.5;
		this.about = 1;
		this.play('about', 'about-' + this.run + (right ? '-r' : ''), {
			hold: 1,
			fade: 0.1,
			time: h < 0.3 ? (h * one) / 2 : 0,
			speed: 1.12,
		});
	}
	update(dt) {
		dt = min(dt, 0.05);
		this.think(dt);
		const L = this.life;
		const r = L.root;
		const a = L.a;
		const U = L.U || {};
		const k = this.k;
		const { m, an } = this.input();
		const air = this.st === 'air';
		r.e = [0, 0, 0];
		let d = [0, 0, 0];
		let real = 0;
		const off = m ? wrap(an - this.face) : 0;
		// 1. the ground this frame's animation covers
		if (a && U.keyed && !air) {
			if (this.st === 'gait' && L.loop) {
				const run = this.kind === 'run';
				const want = run
					? 0.9 + 0.18 * clamp((m - 0.56) / 0.44, 0, 1)
					: 0.84 + 0.34 * clamp((m - 0.14) / 0.5, 0, 1);
				this.rate = ease(this.rate || 1, m ? want * clamp(this.held ?? 1, 0.45, 1) : 1, 6, dt);
				a.timeScale = this.rate;
			}
			const T = travelled(a.getClip(), a.time, min(L.dur, a.time + dt * a.timeScale));
			if (T) {
				r.e = T;
				d = [T[0], T[1], T[2] * (/turn/.test(this.st) ? abs(this.about) : 1)];
			} else if (L.loop && U.speed) {
				r.e = [0, U.speed * a.timeScale * dt, 0];
				d = r.e.slice();
			}
			// a change of pace is spread over the blend, so nobody is pulled along by a new clip
			const sp = d[1] / dt;
			const pull = this.st === 'gait' && L.loop ? clamp((sp - (this.flow ?? sp)) * 0.065, -0.15, 0.15) : 0;
			this.pushV = (this.pushV || 0) + ((pull * 2.2 - (r.push || 0)) * 130 - (this.pushV || 0) * 12) * dt;
			r.push = clamp((r.push || 0) + this.pushV * dt, -0.2, 0.2);
			r.late = ease(r.late || 0, r.push, 9, dt);
			if (this.st === 'gait' || (this.st === 'stop' && this.t < 0.2)) {
				this.flow = ease(this.flow ?? sp, sp, this.st === 'gait' && !L.loop ? 40 : 11, dt);
				d[1] = this.flow * dt;
			} else this.flow = sp;
		} else if (!air) this.flow = 0;

		const steer = m && (this.st === 'gait' || (this.st === 'land' && this.t > 0.08));
		const top = this.kind === 'run' ? 4.2 : 3.8;
		this.spin = ease(this.spin, steer ? clamp(off * 7, -top, top) : 0, steer ? 12 : 16, dt);
		if (abs(this.spin) < 1e-3) this.spin = 0;
		let turn = this.spin * dt;
		if (this.st === 'act' && this.quick !== null && this.quick !== undefined) {
			turn = wrap(this.quick - this.face) * (1 - exp(-dt * 26));
			if (this.t > 0.16) this.quick = null;
		}
		d[2] += turn;
		r.steer = ease(r.steer, clamp(this.spin / 3.4, -1, 1), 9, dt);
		r.bank = ease(r.bank, clamp(this.spin * (this.flow || 0) * 0.021, -0.24, 0.24), 8, dt);
		// 3. go there, unless something is in the way
		const p = this.p;
		const f = this.face;
		const dx = (cos(f) * d[0] + sin(f) * d[1]) * k;
		const dz = (-sin(f) * d[0] + cos(f) * d[1]) * k;
		const x0 = p.x;
		const z0 = p.z;
		const mv = air ? [this.flight.x * dt, this.flight.z * dt] : [dx, dz];
		if (!this.wall(p.x + mv[0], p.z, p.y)) p.x += mv[0];
		else this.flight.x = 0;
		if (!this.wall(p.x, p.z + mv[1], p.y)) p.z += mv[1];
		else this.flight.z = 0;
		const rr = hypot(p.x, p.z);
		if (rr > R0 - 0.5) {
			p.x *= (R0 - 0.5) / rr;
			p.z *= (R0 - 0.5) / rr;
		}
		const gx = p.x - x0;
		const gz = p.z - z0;
		const asked = hypot(...mv);
		real = hypot(gx, gz);
		this.held = asked > 1e-4 ? ease(this.held ?? 1, real / asked, 12, dt) : 1;
		this.stuck = asked > 1e-4 && real < asked * 0.4 && m ? this.stuck + dt : 0;
		/* rubbing along a wall slows the feet as well */ this.pace = air
			? this.pace
			: ease(this.pace, real / dt, 20, dt);
		r.d = [(cos(f) * gx - sin(f) * gz) / k, (sin(f) * gx + cos(f) * gz) / k, d[2]];
		this.face = wrap(f + d[2]);
		// 4. up and down
		const g = this.ground(p.x, p.z, p.y);
		if (this.st === 'jump' && a && /^jump-start/.test(L.name) && a.time >= LAUNCH * L.dur) {
			if (m) this.flight.set(sin(an), 0, cos(an)).multiplyScalar(1.3 + m * 1.5);
			this.pace = this.flight.length();
			this.leave(HOP);
		} else if (air) {
			this.vy -= GRAV * dt;
			p.y += this.vy * dt;
			if (m) {
				const w = max(this.pace, 1.4 + m * 1.6);
				this.flight.lerp(new V3(sin(an) * w, 0, cos(an) * w), 1 - exp(-dt * 2.4));
				this.face = wrap(this.face + off * (1 - exp(-dt * 5)));
			}
			if (/^jump-air/.test(L.name) && a) {
				a.timeScale = 0;
				a.time = clamp((10 - (10 * this.vy) / HOP) / 20, 0, 0.999) * L.dur;
			}
			if (this.vy < 0 && p.y <= g) {
				p.y = g;
				const on = this.flight.length() > 1.5 && m;
				this.pace = on ? this.flight.length() : 0;
				this.flow = this.pace / k;
				this.play('land', on ? this.landing() : 'jump-land', {
					hold: on ? 1 : 0,
					fade: 0.05,
					speed: on ? 1 : 1.15,
				});
			}
		} else if (p.y > g + 0.03) this.leave(0);
		else p.y = g;
		const h = this.h.group;
		h.position.copy(p);
		h.rotation.set(0, this.face, 0);
		if (this.sun?.at) this.sun.at(p);
		this.camera(dt, m, gx / dt, gz / dt);
		L.update(dt, this.cam);
	}

	camera(dt, m, vx, vz) {
		const w = 10;
		const t = this.look;
		const q = this.p;
		const lead = 2 / w;
		const gx = q.x + vx * lead;
		const gy = q.y + this.head * 0.72 + (this.st === 'air' ? this.vy * 0.05 + 0.12 : 0);
		const gz = q.z + vz * lead;
		const v = this.lookV;
		const k = 1 / (1 + w * dt) ** 2;
		const wy = 9;
		const ky = 1 / (1 + wy * dt) ** 2;
		v.x = (v.x + w * w * (gx - t.x) * dt) * k;
		v.z = (v.z + w * w * (gz - t.z) * dt) * k;
		v.y = (v.y + wy * wy * (gy - t.y) * dt) * ky;
		t.addScaledVector(v, dt);
		this.quiet += dt;
		if (m && this.quiet > 1.4 && this.pace > 0.6) {
			const b = wrap(this.face + PI - this.yaw);
			const s = sin(b);
			if (abs(b) < 2.4) this.drift = ease(this.drift || 0, s * 0.75 * min(1, this.pace / 3), 2, dt);
			else this.drift = ease(this.drift || 0, 0, 2, dt);
		} else this.drift = ease(this.drift || 0, 0, 4, dt);
		this.yaw += this.drift * dt;
		const fov = 38 + 5 * clamp((this.pace - 2) / 3, 0, 1) + (this.st === 'act' && this.t < 0.3 ? 3 : 0);
		if (abs((this.fov = ease(this.fov, fov, 5, dt)) - this.cam.fov) > 0.01) {
			this.cam.fov = this.fov;
			this.cam.updateProjectionMatrix();
		}
		const c = cos(this.pitch) * this.dist;
		this.cam.position.set(
			t.x + sin(this.yaw) * c,
			max(0.15, t.y + sin(this.pitch) * this.dist),
			t.z + cos(this.yaw) * c,
		);
		this.cam.lookAt(t);
		this.clearView(dt);
	}

	clearView(dt) {
		const c = this.cam.position;
		const q = this.p;
		const F = [c.x, c.y, c.z];
		for (const B of this.boxes || []) {
			let hid = 0;
			for (const y of [0.08, 0.45, 0.8]) {
				const T = [q.x, q.y + this.head * y, q.z];
				let t0 = 0;
				let t1 = 1;
				for (let i = 0; i < 3; i++) {
					const v = T[i] - F[i];
					const lo = (B.a[i] - F[i]) / (v || 1e-9);
					const hi = (B.b[i] - F[i]) / (v || 1e-9);
					t0 = max(t0, min(lo, hi));
					t1 = min(t1, max(lo, hi));
				}
				if (t1 > t0 + 1e-3) {
					hid = 1;
					break;
				}
			}
			B.t = hid ? 1 : (B.t || 0) - dt;
			const off = B.t > 0;
			B.o = ease(B.o, off ? 0.1 : 1, off ? 14 : 5, dt);
			B.m.material.opacity = B.o > 0.995 ? 1 : B.o;
		}
	}
	dispose() {
		this.btn?.remove();
		this.sun?.dispose();
		removeEventListener('keydown', this.onkey);
		drop(this.h);
		this.scene.traverse(o => {
			if (o.isMesh) {
				o.geometry.dispose();
				o.material.dispose?.();
			}
		});
	}
}
