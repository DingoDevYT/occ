// Writes a .glb file (glTF 2.0) from plain numbers, using only what every engine reads: no extensions, PNG pictures, four weights a point
const { abs, min, max, sqrt, acos, round } = Math;
const TYPE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const KIND = new Map([
	[Int8Array, 5120],
	[Uint8Array, 5121],
	[Int16Array, 5122],
	[Uint16Array, 5123],
	[Uint32Array, 5125],
	[Float32Array, 5126],
]);
export class Glb {
	constructor() {
		this.parts = [];
		this.size = 0;
		this.same = new Map();
		this.keyList = { parts: [], size: 0, acc: [] };
		this.json = {
			asset: { version: '2.0', generator: 'OCC' },
			scene: 0,
			scenes: [],
			nodes: [],
			meshes: [],
			materials: [],
			skins: [],
			accessors: [],
			bufferViews: [],
			buffers: [],
		};
	}
	view(a, target) {
		const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
		const pad = -u.length & 3;
		this.parts.push(u);
		if (pad) this.parts.push(new Uint8Array(pad));
		this.json.bufferViews.push({
			buffer: 0,
			byteOffset: this.size,
			byteLength: u.length,
			...(target ? { target } : {}),
		});
		this.size += u.length + pad;
		return this.json.bufferViews.length - 1;
	}

	put(a, type, { norm, ends, target } = {}) {
		const n = TYPE[type];
		const q = {
			bufferView: this.view(a, target),
			componentType: KIND.get(a.constructor),
			count: a.length / n,
			type,
			...(norm ? { normalized: true } : {}),
			...(ends ? limits(a, n) : {}),
		};
		this.json.accessors.push(q);
		return this.json.accessors.length - 1;
	}

	keys(a, type, ends) {
		const n = TYPE[type];
		const k = type + Array.from(a.subarray(0, 24)).join() + '|' + a.length;
		if (a.length <= 24 && this.same.has(k)) return this.same.get(k);
		const v = this.keyList;
		const q = {
			bufferView: -1,
			byteOffset: v.size,
			componentType: 5126,
			count: a.length / n,
			type,
			...(ends ? limits(a, n) : {}),
		};
		v.parts.push(a);
		v.size += a.byteLength;
		v.acc.push(q);
		const i = this.json.accessors.push(q) - 1;
		if (a.length <= 24) this.same.set(k, i);
		return i;
	}
	picture(png) {
		const j = this.json;
		(j.images ||= []).push({ bufferView: this.view(png), mimeType: 'image/png', name: 'Colours' });
		j.samplers ||= [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
		(j.textures ||= []).push({ source: j.images.length - 1, sampler: 0 });
		return j.textures.length - 1;
	}
	done() {
		const j = this.json;
		const K = this.keyList;
		if (K.size) {
			const all = new Float32Array(K.size / 4);
			let o = 0;
			for (const p of K.parts) {
				all.set(p, o);
				o += p.length;
			}
			const v = this.view(all);
			for (const q of K.acc) q.bufferView = v;
		}
		j.buffers = [{ byteLength: this.size }];
		for (const k of ['skins', 'materials', 'meshes']) if (!j[k].length) delete j[k];
		let t = new TextEncoder().encode(JSON.stringify(j));
		if (t.length & 3) {
			const p = new Uint8Array(t.length + (-t.length & 3)).fill(32);
			p.set(t);
			t = p;
		}
		const out = new Uint8Array(28 + t.length + this.size);
		const d = new DataView(out.buffer);
		[0x46546c67, 2, out.length, t.length, 0x4e4f534a].forEach((v, i) => d.setUint32(i * 4, v, true));
		out.set(t, 20);
		d.setUint32(20 + t.length, this.size, true);
		d.setUint32(24 + t.length, 0x004e4942, true);
		let at = 28 + t.length;
		for (const p of this.parts) {
			out.set(p, at);
			at += p.length;
		}
		return out;
	}
}
export function limits(a, n) {
	const lo = Array(n).fill(Infinity);
	const hi = Array(n).fill(-Infinity);
	for (let i = 0; i < a.length; i++) {
		const c = i % n;
		if (a[i] < lo[c]) lo[c] = a[i];
		if (a[i] > hi[c]) hi[c] = a[i];
	}
	const f = l =>
		l.map(v => {
			const q = +v.toPrecision(7);
			return Math.fround(q) === v ? q : v;
		});
	return { min: f(lo), max: f(hi) };
} // the shortest way to write exactly the same number
// Four weights as bytes that add up to exactly 255
export function bytes4(w, out, at) {
	let s = 0;
	let big = 0;
	for (let e = 0; e < 4; e++) {
		out[at + e] = round(w[e] * 255);
		s += out[at + e];
		if (w[e] > w[big]) big = e;
	}
	out[at + big] += 255 - s;
}

// PNG
const CRC = (() => {
	const t = new Uint32Array(256);
	for (let i = 0; i < 256; i++) {
		let c = i;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		t[i] = c;
	}
	return t;
})();
export const crc = (...l) => {
	let c = -1;
	for (const u of l) for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8);
	return (c ^ -1) >>> 0;
};
// px: RGBA bytes, first row on top
export async function png(px, w, h) {
	let ch = 3;
	for (let i = 3; i < px.length; i += 4)
		if (px[i] !== 255) {
			ch = 4;
			break;
		}
	const L = w * ch;
	const raw = new Uint8Array((L + 1) * h);
	const row = new Uint8Array(L);
	const old = new Uint8Array(L);
	const t = [0, 1, 2, 4].map(() => new Uint8Array(L));
	let at = 0;
	for (let y = 0; y < h; y++) {
		for (let x = 0, i = y * w * 4, o = 0; x < w; x++, i += 4) {
			row[o++] = px[i];
			row[o++] = px[i + 1];
			row[o++] = px[i + 2];
			if (ch === 4) row[o++] = px[i + 3];
		}
		const cost = [0, 0, 0, 0];
		for (let x = 0; x < L; x++) {
			const a = x >= ch ? row[x - ch] : 0;
			const b = old[x];
			const c = x >= ch ? old[x - ch] : 0;
			const v = row[x];
			const p = a + b - c;
			const pa = abs(p - a);
			const pb = abs(p - b);
			const pc = abs(p - c);
			const q = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
			const r = [v, (v - a) & 255, (v - b) & 255, (v - q) & 255];
			for (let k = 0; k < 4; k++) {
				t[k][x] = r[k];
				cost[k] += r[k] < 128 ? r[k] : 256 - r[k];
			}
		}
		let k = 0;
		for (let e = 1; e < 4; e++) if (cost[e] < cost[k]) k = e;
		raw[at++] = [0, 1, 2, 4][k];
		raw.set(t[k], at);
		at += L;
		old.set(row);
	}
	const z = new Uint8Array(
		await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer(),
	);
	const E = new TextEncoder();
	const chunk = (n, d) => {
		const o = new Uint8Array(12 + d.length);
		const v = new DataView(o.buffer);
		const name = E.encode(n);
		v.setUint32(0, d.length);
		o.set(name, 4);
		o.set(d, 8);
		v.setUint32(8 + d.length, crc(name, d));
		return o;
	};
	const head = new Uint8Array(13);
	const v = new DataView(head.buffer);
	v.setUint32(0, w);
	v.setUint32(4, h);
	head.set([8, ch === 4 ? 6 : 2, 0, 0, 0], 8);
	const out = [
		Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
		chunk('IHDR', head),
		chunk('sRGB', Uint8Array.of(0)),
		chunk('IDAT', z),
		chunk('IEND', new Uint8Array(0)),
	];
	const all = new Uint8Array(out.reduce((s, q) => s + q.length, 0));
	let o = 0;
	for (const q of out) {
		all.set(q, o);
		o += q.length;
	}
	return all;
}

export function bleed(px, w, h, steps) {
	const from = new Int32Array(w * h).fill(-1);
	let ring = [];
	for (let i = 0; i < w * h; i++)
		if (px[i * 4 + 3]) from[i] = i;
		else {
			const x = i % w;
			if (
				(x && px[i * 4 - 1]) ||
				(x < w - 1 && px[i * 4 + 7]) ||
				(i >= w && px[(i - w) * 4 + 3]) ||
				(i < w * (h - 1) && px[(i + w) * 4 + 3])
			)
				ring.push(i);
		}
	for (let s = 0; s < steps && ring.length; s++) {
		const next = [];
		const set = [];
		for (const i of ring) {
			if (from[i] >= 0) continue;
			const x = i % w;
			let f = -1;
			if (x && from[i - 1] >= 0) f = from[i - 1];
			else if (x < w - 1 && from[i + 1] >= 0) f = from[i + 1];
			else if (i >= w && from[i - w] >= 0) f = from[i - w];
			else if (i < w * (h - 1) && from[i + w] >= 0) f = from[i + w];
			if (f < 0) continue;
			set.push(i, f);
		}
		for (let k = 0; k < set.length; k += 2) {
			const i = set[k];
			const x = i % w;
			from[i] = set[k + 1];
			for (let c = 0; c < 4; c++) px[i * 4 + c] = px[from[i] * 4 + c];
			if (x && from[i - 1] < 0) next.push(i - 1);
			if (x < w - 1 && from[i + 1] < 0) next.push(i + 1);
			if (i >= w && from[i - w] < 0) next.push(i - w);
			if (i < w * (h - 1) && from[i + w] < 0) next.push(i + w);
		}
		ring = next;
	}
	return from;
}

// fewer keys

export function thin(times, vals, n, tol) {
	const N = times.length;
	const keep = new Uint8Array(N);
	const at = i => i * n;
	keep[0] = keep[N - 1] = 1;
	const off = (a, b, i) => {
		const u = (times[i] - times[a]) / (times[b] - times[a] || 1);
		if (n === 3) {
			let s = 0;
			for (let c = 0; c < 3; c++) {
				const d = vals[at(a) + c] + (vals[at(b) + c] - vals[at(a) + c]) * u - vals[at(i) + c];
				s += d * d;
			}
			return sqrt(s);
		}
		let d = 0;
		for (let c = 0; c < 4; c++) d += vals[at(a) + c] * vals[at(b) + c];
		const g = d < 0 ? -1 : 1;
		const q = [0, 0, 0, 0];
		let l = 0;
		let e = 0;
		for (let c = 0; c < 4; c++) {
			q[c] = vals[at(a) + c] * (1 - u) + vals[at(b) + c] * g * u;
			l += q[c] * q[c];
		}
		l = sqrt(l) || 1;
		for (let c = 0; c < 4; c++) e += (q[c] / l) * vals[at(i) + c];
		return 2 * acos(min(1, abs(e)));
	};
	const todo = [[0, N - 1]];
	while (todo.length) {
		const [a, b] = todo.pop();
		let w = tol;
		let k = -1;
		for (let i = a + 1; i < b; i++) {
			const d = off(a, b, i);
			if (d > w) {
				w = d;
				k = i;
			}
		}
		if (k < 0) continue;
		keep[k] = 1;
		todo.push([a, k], [k, b]);
	}
	const ix = [];
	for (let i = 0; i < N; i++) if (keep[i]) ix.push(i);
	return {
		t: Float32Array.from(ix, i => times[i]),
		v: Float32Array.from(ix.flatMap(i => Array.from(vals.subarray(at(i), at(i) + n)))),
	};
}
