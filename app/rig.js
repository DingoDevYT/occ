// The skeleton of an exported character
const { abs, min, max, round, hypot } = Math;
const FINGERS = ['Index', 'Little', 'Middle', 'Ring', 'Thumb'];
// Every character has exactly these, first and in this order, whatever it wears
export const BODY = [
	'Root',
	...['Hips', 'Spine', 'Chest', 'UpperChest', 'Neck', 'Head'].map(n => 'J_Bip_C_' + n),
	'J_Adj_L_FaceEye',
	'J_Adj_R_FaceEye',
	...['L', 'R'].flatMap(s =>
		['Shoulder', 'UpperArm', 'LowerArm', 'Hand', ...FINGERS.flatMap(f => [1, 2, 3].map(i => f + i))].map(
			n => `J_Bip_${s}_${n}`,
		),
	),
	...['L', 'R'].flatMap(s => ['UpperLeg', 'LowerLeg', 'Foot', 'ToeBase'].map(n => `J_Bip_${s}_${n}`)),
];
// What other programs call them
export const NAMES = (() => {
	const o = { Root: { unreal: 'root', godot: 'Root', roblox: 'HumanoidRootPart' } };
	const add = (n, unity, unreal, godot, mixamo, vrm, roblox) => {
		o[n] = {
			unity,
			unreal,
			godot,
			mixamo: mixamo && 'mixamorig:' + mixamo,
			vrm,
			...(roblox ? { roblox } : {}),
		};
	};
	[
		['Hips', 'pelvis', 'LowerTorso'],
		['Spine', 'spine_01', 'UpperTorso'],
		['Chest', 'spine_02'],
		['UpperChest', 'spine_03'],
		['Neck', 'neck_01'],
		['Head', 'head', 'Head'],
	].forEach(([n, u, r]) =>
		add(
			'J_Bip_C_' + n,
			n,
			u,
			n,
			{ Chest: 'Spine1', UpperChest: 'Spine2' }[n] || n,
			n[0].toLowerCase() + n.slice(1),
			r,
		),
	);
	for (const [S, s, W] of [
		['L', 'l', 'Left'],
		['R', 'r', 'Right'],
	]) {
		const w = W.toLowerCase();
		const b = n => `J_Bip_${S}_${n}`;
		add(`J_Adj_${S}_FaceEye`, W + 'Eye', undefined, W + 'Eye', undefined, w + 'Eye');
		[
			['Shoulder', 'clavicle_', 'Shoulder'],
			['UpperArm', 'upperarm_', 'Arm', 'UpperArm'],
			['LowerArm', 'lowerarm_', 'ForeArm', 'LowerArm'],
			['Hand', 'hand_', 'Hand', 'Hand'],
			['UpperLeg', 'thigh_', 'UpLeg', 'UpperLeg'],
			['LowerLeg', 'calf_', 'Leg', 'LowerLeg'],
			['Foot', 'foot_', 'Foot', 'Foot'],
			['ToeBase', 'ball_', 'ToeBase'],
		].forEach(([n, u, m, r]) => {
			const t = n === 'ToeBase' ? 'Toes' : n;
			add(b(n), W + t, u + s, W + t, W + m, w + t, r && W + r);
		});
		for (const f of FINGERS)
			for (const i of [1, 2, 3]) {
				const th = f === 'Thumb';
				const seg = ['Proximal', 'Intermediate', 'Distal'][i - 1];
				const tv = ['Metacarpal', 'Proximal', 'Distal'][i - 1];
				add(
					b(f + i),
					W + f + seg,
					(f === 'Little' ? 'pinky' : f.toLowerCase()) + '_0' + i + '_' + s,
					W + f + (th ? tv : seg),
					W + 'Hand' + (f === 'Little' ? 'Pinky' : f) + i,
					w + f + (th ? tv : seg),
				);
			}
	}
	return o;
})();

const CLOTH = { skirt: 'Skirt', longskirt: 'Skirt', dress: 'Dress', coat: 'Coat', cape: 'Cape' };
const cap = s => s[0].toUpperCase() + s.slice(1);
const pad = i => String(i).padStart(2, '0');
const spread = (n, m) => [...new Set(Array.from({ length: m }, (_, i) => round((i * (n - 1)) / (m - 1))))];
const family = (id, key = '') => {
	const sw = /^sw:([A-Za-z]+)/.exec(id);
	if (sw) return 'Loose_' + sw[1].replace(/([LR])$/, '_$1');
	if (
		/^(hair|fringe|sidelocks|backhair|hx\d|locks?)\b/i.test(id) ||
		/^(hair|fringe|sidelocks|backhair|hx\d|locks?)$/.test(key) ||
		/Hair/.test(id)
	)
		return 'Hair';
	const n = (/[A-Za-z]+/.exec(id.replace(/([:_])?[LR]?\d+$/, '')) || ['Part'])[0];
	return { ears: 'Ear', wings: 'Wing', horns: 'Horn', tails: 'Tail' }[n] || cap(n);
};

// av: { J: places, par: parents, bones: names in the order the weights use, springs, sheets }
export function rig(av, used, k = 1) {
	const { J, par } = av;
	const at = Object.fromEntries(av.bones.map((n, i) => [n, i]));
	const core = new Set(BODY);
	const bones = [];
	const ix = {};
	const name = {};
	const put = (n, parent, p, o = {}) => {
		ix[n] = bones.length;
		bones.push({ name: n, parent: parent === null ? -1 : ix[parent], at: p.map(v => v * k), ...o });
		return ix[n];
	};
	const zero = J.Root || [0, 0, 0];
	const home = n => {
		while (n && !core.has(n)) n = par[n];
		return n || 'Root';
	};
	for (const n of BODY) {
		if (!J[n]) throw new Error('no bone ' + n);
		let p = par[n];
		while (p && !core.has(p)) p = par[p];
		put(n, n === 'Root' ? null : p || 'Root', n === 'Root' ? [0, 0, 0] : J[n]);
	}
	const to = new Array(av.bones.length).fill(-1);
	av.bones.forEach((n, i) => {
		if (core.has(n)) to[i] = ix[n];
	});
	const springs = [];
	const free = f => {
		let n = f;
		let i = 2;
		while (seen.has(n)) n = f + '_' + i++;
		seen.add(n);
		return n;
	};
	const seen = new Set();

	const net = new Map();
	const sheets = [];
	for (const s of av.sheets || []) {
		const { N, R, ids, closed } = s;
		const F = free(CLOTH[s.name] || cap(s.name || s.key));
		const m = N <= 5 ? N : round((N - 1) / 2) + 1;
		const cols = closed
			? Array.from({ length: Math.ceil(N / 2) }, (_, i) => i * 2)
			: s.split
				? [
						...spread(N / 2, max(2, round(N / 4) + 1)),
						...spread(N / 2, max(2, round(N / 4) + 1)).map(i => i + N / 2),
					]
				: spread(N, m);
		const rows = R <= 4 ? Array.from({ length: R }, (_, i) => i) : spread(R, 4);
		const roots = [];
		const chain = [];
		cols.forEach((c, ci) => {
			let up = s.home;
			chain.push([]);
			rows.forEach((r, ri) => {
				const end = ri === rows.length - 1;
				const n = `${F}_${pad(ci + 1)}_${end ? 'end' : ri + 1}`;
				chain[ci].push(put(n, up, J[ids[r * N + c]], end ? { end: 1 } : {}));
				if (!ri) roots.push(n);
				up = n;
			});
		});
		springs.push({
			name: F,
			what: s.cape ? 'cape' : 'cloth',
			roots,
			stiffness: 0.5,
			drag: 0.5,
			gravity: 0.3,
		});
		const mid = c => bones[chain[c][min(1, rows.length - 1)]].at;
		const gap = cols.map((_, c) => {
			const l = [c - 1, c + 1]
				.map(q => (closed ? (q + cols.length) % cols.length : q))
				.filter(q => cols[q] !== undefined && q >= 0)
				.map(q => hypot(mid(q)[0] - mid(c)[0], mid(q)[2] - mid(c)[2]));
			return max(...l) / 2;
		});
		const spec = { s, F, cols, rows, chain, gap, cape: !!s.cape };
		sheets.push(spec);
		ids.forEach((id, q) => {
			if (at[id] !== undefined) net.set(at[id], { spec, c: q % N, r: Math.floor(q / N) });
		});
	}

	const kids = {};
	for (const n of av.bones)
		if (!core.has(n) && !net.has(at[n])) {
			let p = par[n];
			while (p && at[p] === undefined) p = par[p];
			(kids[p] ||= []).push(n);
		}
	const live = n => used[at[n]] || (kids[n] || []).some(live);
	const ends = {};
	for (const n in par) if (/_end$/.test(n) && par[n]) ends[par[n]] = n;
	const heads = [];
	for (const p of [...BODY, ...av.bones.filter(n => net.has(at[n]))])
		for (const n of kids[p] || [])
			if (live(n)) heads.push([n, net.has(at[p]) ? home(p) : p]);
			else
				(function drop(q) {
					to[at[q]] = ix[home(q)];
					(kids[q] || []).forEach(drop);
				})(n);
	const springOf = new Map();
	for (const s of av.springs || []) for (const b of s.bones) springOf.set(b, s);
	const fam = new Map();
	for (const [n, p] of heads) {
		const s = springOf.get(n);
		const F = family(n, s?.key);
		const sd = !/_[LR]$/.test(F) && /(?:[:_]|[a-z])([LR])\d*$/.exec(n);
		const f = F + (sd ? '_' + sd[1] : '');
		(fam.get(f) || fam.set(f, []).get(f)).push([n, p, s]);
	}
	for (const [f, l] of fam) {
		const F = free(f);
		const roots = [];
		const S = l.find(e => e[2])?.[2];
		let nr = 0;
		const many =
			l.length > 1 ||
			l.some(([n]) => {
				let q = n;
				for (;;) {
					const c = (kids[q] || []).filter(live);
					if (c.length > 1) return true;
					if (!c.length) return false;
					q = c[0];
				}
			});
		const walk = (n, up, lead, j) => {
			const nn = `${lead}_${j}`;
			to[at[n]] = put(nn, up, J[n]);
			name[n] = nn;
			const c = (kids[n] || []).filter(
				q =>
					live(q) ||
					((function drop(z) {
						to[at[z]] = to[at[n]];
						(kids[z] || []).forEach(drop);
					})(q),
					false),
			);
			c.forEach((q, i) => (i ? walk(q, nn, many ? `${F}_${pad(++nr)}` : F, 1) : walk(q, nn, lead, j + 1)));
			if (!c.length) {
				const e = ends[n];
				const a = J[n];
				const b =
					e && J[e]
						? J[e]
						: par[n] && J[par[n]] && !core.has(par[n])
							? a.map((v, i) => v + (v - J[par[n]][i]) * 0.8)
							: null;
				if (b && hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.004) put(lead + '_end', nn, b, { end: 1 });
			}
		};
		for (const [n, p] of l) {
			const lead = many ? `${F}_${pad(++nr)}` : F;
			walk(n, p, lead, 1);
			roots.push(lead + '_1');
		}
		springs.push({
			name: F,
			what: /^Hair/.test(F) ? 'hair' : /^Tail/.test(F) ? 'tail' : /^(Ear|Wing)/.test(F) ? 'part' : 'cloth',
			roots,
			stiffness: +(S?.stiff ?? 0.5).toFixed(2),
			drag: +(S?.drag ?? 0.4).toFixed(2),
			gravity: +(S?.grav ?? 0).toFixed(2),
		});
	}
	to.forEach((v, i) => {
		if (v < 0 && !net.has(i)) to[i] = ix[home(av.bones[i])];
	});
	// old weights -> at most four new ones
	const W = new Map();
	const weigh = (si, sw, v) => {
		W.clear();
		const add = (b, w) => {
			if (w > 0) W.set(b, (W.get(b) || 0) + w);
		};
		let on = null;
		let w0 = 0;
		let c0 = 0;
		let cu = 0;
		let rv = 0;
		for (let e = v * 4; e < v * 4 + 4; e++) {
			const w = sw[e];
			if (!(w > 0)) continue;
			const g = net.get(si[e]);
			if (!g) {
				add(to[si[e]], w);
				continue;
			}
			if (!on) {
				on = g.spec;
				c0 = g.c;
			}
			const N = on.s.N;
			let d = g.c - c0;
			if (on.s.closed) d = ((((d + N / 2) % N) + N) % N) - N / 2;
			cu += d * w;
			rv += g.r * w;
			w0 += w;
		}
		if (on) {
			const { s, cols, rows, chain } = on;
			const N = s.N;
			let u = c0 + cu / w0;
			let a = 0;
			let b = 0;
			let f = 0;
			if (s.closed) {
				u = ((u % N) + N) % N;
				a = cols.length - 1;
				while (cols[a] > u) a--;
				b = (a + 1) % cols.length;
				f = (u - cols[a]) / ((b ? cols[b] : N) - cols[a]);
			} else {
				while (a < cols.length - 2 && cols[a + 1] <= u) a++;
				b = a + 1;
				f = min(1, max(0, (u - cols[a]) / (cols[b] - cols[a])));
			}
			const r = rv / w0;
			let j = 0;
			while (j < rows.length - 2 && rows[j + 1] <= r + 1e-4) j++;
			const x = min(1, max(0, (r - rows[j]) / (rows[j + 1] - rows[j])));
			const soft = 0.35;
			let j2 = j;
			let g = 0;
			if (j && x < soft) {
				j2 = j - 1;
				g = 0.5 * (1 - x / soft);
			} else if (j < rows.length - 2 && x > 1 - soft) {
				j2 = j + 1;
				g = (0.5 * (x - 1 + soft)) / soft;
			}
			for (const [q, w] of [
				[a, 1 - f],
				[b, f],
			]) {
				add(chain[q][j], w0 * w * (1 - g));
				add(chain[q][j2], w0 * w * g);
			}
		}
		const l = [...W].sort((x, y) => y[1] - x[1]).slice(0, 4);
		const s = l.reduce((x, e) => x + e[1], 0) || 1;
		while (l.length < 4) l.push([0, 0]);
		return l.map(([b, w]) => [b, w / s]);
	};
	const cloth = new Set(sheets.flatMap(q => q.chain.flat()));
	return { bones, ix, springs, weigh, sheets, k, soft: b => cloth.has(b), names: name };
}
