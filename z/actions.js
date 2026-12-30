import { move, later, ready, moves, curve, REST } from './keys.js';
import { passage, area, V, reach, gap, toes, pitch, join, stance } from './footwork.js';
export const LAUNCH = 5.2 / 8; // how far into jump-start the feet let go
const BODY = {
	masc: { add: { 'arm.out': 4, 'roll.yaw': 3 } },
	heavy: { scale: { fps: 0.9 }, add: { 'arm.out': 10, 'foot.out': 2 } },
	petit: { scale: { fps: 1.06, 'head.tilt': 1.4 }, add: { 'arm.out': 10 } },
};
const act = { fps: 24, loop: 0, mode: 'action', versions: BODY };
const petitUp = K => ({
	...BODY,
	petit: { ...BODY.petit, add: { ...BODY.petit.add, 'foot.lift': 1.4 }, tracks: { 'hips.up': K } },
}); // short legs need more to come out straight

move('jump-start', {
	...act,
	versions: {
		...petitUp([
			[0, -1.5],
			[3, -27],
			[5.4, 15.5],
			[8, 17.5],
		]),
	},
	len: 8,
	fade: 0.06,
	air: 1,
	mark: { 0: 'stand', 3: 'crouch', 5: 'push' },
	plant: { L: [[0, 5.2]], R: [[0, 5.2]] },
	poses: [
		{
			f: 0,
			hips: [0, -1.5, 0],
			pelvis: [0, 0, 0],
			chest: [2, 0, 0],
			head: [0, 0, 0],
			arm: [0, 14, 10],
			elb: [18, 6],
			sh: [0, 0],
			roll: [0],
			foot: [6.6, 0, 0],
			fin: 'relax',
			stretch: [0, 0, 0],
			leglen: [0, 0],
		},
		{
			f: 3,
			hips: [0, -27, -5],
			pelvis: [30, 0, 0],
			chest: [34, 0, 0],
			head: [6, 0, 0],
			arm: [-58, 20, 0],
			elb: [16, 0],
			sh: [-3, -10],
			roll: [2],
			fin: { fist: 0.6, relax: 0.4 },
			stretch: [-3, -5, -2],
			leglen: [-3, -3],
		},
		{
			f: 5.2,
			hips: [0, 7.5, 3],
			pelvis: [4, 0, 0],
			chest: [-8, 0, 0],
			head: [-10, 0, 0],
			arm: [84, 66, 4],
			elb: [20, 0],
			sh: [10, 4],
			roll: [56],
			foot: [6.6, 0, 0],
			stretch: [2, 5, 2],
			leglen: [4, 4],
		},
		{
			f: 8,
			hips: [0, 8, 1],
			pelvis: [2, 0, 0],
			chest: [-10, 0, 0],
			head: [-9, 0, 0],
			armL: [136, 54, 6],
			armR: [108, 62, 0],
			elb: [22, 0],
			sh: [14, 4],
			roll: [58],
			footL: [6.6, 2, -6],
			footR: [6.6, 5, -12],
			fin: 'open',
			stretch: [1, 3, 1],
			leglen: [2, 2],
		},
	],
	tracks: {
		'handL.flex': [
			[0, 5],
			[4, 20],
			[6.4, 26],
			[8, 4],
		],
		'handR.flex': [
			[0, 5],
			[4, 20],
			[6.4, 26],
			[8, 4],
		],
	},
});

move('jump-air', {
	...act,
	versions: petitUp([
		[0, 17.5],
		[10, 6],
		[20, 6],
	]),
	len: 20,
	fade: 0.12,
	air: 1,
	clear: 0,
	mark: { 0: 'rise', 10: 'top', 20: 'fall' },
	poses: [
		{
			f: 0,
			hips: [0, 8, 1],
			pelvis: [2, 0, 0],
			chest: [-10, 0, 0],
			head: [-9, 0, 0],
			armL: [136, 54, 6],
			armR: [108, 62, 0],
			elb: [22, 0],
			sh: [14, 4],
			footL: [6.6, 2, -6],
			footR: [6.6, 5, -12],
			rollL: [58, 4],
			rollR: [58, 4],
			fin: 'open',
			stretch: [1, 3, 1],
			leglen: [2, 2],
			hand: [4, 0],
		},
		{
			f: 10,
			hips: [0, 4, 0],
			pelvis: [14, -8, 3],
			chest: [10, 12, -3],
			head: [3, -2, 0],
			armL: [92, 44, 10],
			armR: [-14, 62, -10],
			elbL: [48, 0],
			elbR: [38, 0],
			sh: [8, 0],
			footL: [7, 44, 22],
			footR: [7, 15, -26],
			rollL: [30, 6],
			rollR: [66, 6],
			fin: { open: 0.6, relax: 0.4 },
			stretch: [0, -1, 0],
			leglen: [0, 0],
			hand: [-8, 0],
		},
		{
			f: 20,
			hips: [0, 2.6, -2],
			pelvis: [8, 0, 0],
			chest: [10, 0, 0],
			head: [16, 0, 0],
			armL: [58, 58, 0],
			armR: [10, 74, -16],
			elbL: [46, 0],
			elbR: [36, 0],
			sh: [14, 0],
			footL: [8, 1.4, 5],
			footR: [8, 6, -5],
			rollL: [22, 8],
			rollR: [30, 8],
			fin: 'open',
			stretch: [1, 2, 1],
			leglen: [2, 2],
			hand: [-16, 0],
		},
	],
});
// Toes, then heels, then the whole weight; the arms come down after the body and the head after them
move('jump-land', {
	...act,
	len: 26,
	fade: 0.05,
	mark: { 0: 'touch', 3: 'squash', 6: 'hold', 14: 'over', 26: 'stand' },
	plant: { L: [[0, 26.5]], R: [[0, 26.5]] },
	poses: [
		{
			f: 0,
			hips: [0, 0.6, -1],
			pelvis: [8, 0, 0],
			chest: [8, 0, 0],
			head: [14, 0, 0],
			armL: [52, 58, 0],
			armR: [10, 74, -14],
			elbL: [46, 0],
			elbR: [36, 0],
			sh: [12, 0],
			roll: [20, 8],
			foot: [8, 0, 0],
			fin: 'open',
			stretch: [1, 2, 1],
			leglen: [3, 3],
			ease: { hips: 'out', pelvis: 'out', leglen: 'out' },
		},
		{
			f: 3,
			hips: [0, -25, -7],
			pelvis: [32, 0, 0],
			chest: [28, 0, 0],
			head: [10, 0, 0],
			armL: [30, 40, 0],
			armR: [-16, 56, -8],
			elb: [40, 0],
			sh: [2, 0],
			roll: [0, 8],
			stretch: [-5, -6, -3],
			leglen: [-4, -4],
			ease: 'settle',
		},
		{
			f: 6,
			hips: [0, -23.6, -6],
			pelvis: [31, 0, 0],
			chest: [31, 0, 0],
			head: [16, 0, 0],
			armL: [2, 26, 0],
			armR: [-34, 32, 0],
			elb: [26, 0],
			sh: [-4, 0],
			stretch: [-3, -3, -1],
			leglen: [-2, -2],
			ease: 'soft',
		},
		{
			f: 14,
			hips: [0, 0.2, 1],
			pelvis: [-1, 0, 0],
			chest: [-5, 0, 0],
			head: [-4, 0, 0],
			arm: [8, 16, 8],
			elb: [16, 0],
			sh: [2, 0],
			stretch: [1, 2, 1],
			leglen: [0, 0],
			ease: 'soft',
		},
		{
			f: 19.5,
			hips: [0, -1.6, 0],
			pelvis: [2, 0, 0],
			chest: [3, 0, 0],
			head: [2, 0, 0],
			arm: [-1, 13, 10],
			elb: [18, 4],
			stretch: [0, -0.6, 0],
			ease: 'soft',
		},
		{
			f: 26,
			hips: [0, -0.7, 0],
			pelvis: [0, 0, 0],
			chest: [0, 0, 0],
			head: [0, 0, 0],
			arm: [2, 12, 12],
			elb: [14, 8],
			sh: [0, 0],
			stretch: [0, 0, 0],
			fin: 'relax',
		},
	],
	tracks: {
		'handL.flex': [
			[0, -16],
			[4, -22],
			[8, 18],
			[15, -4],
			[21, 7],
			[26, 5],
		],
		'handR.flex': [
			[0, -16],
			[4, -22],
			[8, 18],
			[15, -4],
			[21, 7],
			[26, 5],
		],
	},
	lag: { arm: 0.6, elb: 1.4, head: 0.5 },
});

move('kick-spin', {
	...act,
	versions: {
		...BODY,
		heavy: {
			scale: { fps: 0.9, 'footR.out': 0.56, 'footR.lift': 0.8, 'pelvis.tilt': 0.75 },
			add: { 'arm.out': 10 },
		},
	},
	len: 36,
	fade: 0.08,
	clear: 0,
	mark: { 0: 'stand', 5: 'wind up', 10: 'chamber', 13: 'kick', 21: 'land', 27: 'up' },
	gaze: 0,
	plant: {
		L: [
			[0, 5.5],
			[21.5, 36.5],
		],
		R: [
			[0, 7],
			[20.5, 36.5],
		],
	},
	tracks: {
		'toeL.bend': [
			[5.5, 0],
			[7.4, -26],
			[13, -30],
			[17.6, -24],
			[21, 0],
		],
		'root.turn': [
			[0, 0],
			[4.6, 14],
			[6.4, 0],
			[8.6, -86],
			[11, -204],
			[13, -278],
			[14.6, -290],
			[17, -320],
			[21, -366],
			[26, -360],
			[36, -360],
		],
		'root.fwd': [
			[0, 0],
			[5, 0],
			[13, 16],
			[21, 22],
			[36, 22],
		],
		'hips.up': [
			[0, -1],
			[5, -13],
			[8.6, -7],
			[13, -1.4],
			[16, -2.4],
			[21.6, -17],
			[27.6, 0.3],
			[32, -1.2],
			[36, -0.7],
		],
		'hips.side': [
			[0, 0],
			[5, -3],
			[9, 3],
			[13.4, 6],
			[17, 4],
			[21, -1],
			[28, 0],
		],
		'hips.fwd': [
			[0, 0],
			[5, -2],
			[13, 0],
			[36, 0],
		],
		'pelvis.lean': [
			[0, 0],
			[5, 12],
			[9.6, 8],
			[13, 4],
			[21.6, 18],
			[28, -2],
			[33, 0],
		],
		'pelvis.tilt': [
			[0, 0],
			[5, 2],
			[9.4, -14],
			[13.2, -50],
			[15.6, -42],
			[19, -8],
			[22, 2],
			[28, 0],
		],
		'pelvis.turn': [
			[0, 0],
			[5, 12],
			[8, -10],
			[13, 0],
			[21, -4],
			[28, 0],
		],
		'chest.turn': [
			[0, 0],
			[5, 36],
			[8, -26],
			[12, -14],
			[17, 10],
			[22, -16],
			[28, 4],
			[34, 0],
		],
		'chest.lean': [
			[0, 0],
			[5, 16],
			[10, 8],
			[13.4, 2],
			[21.8, 26],
			[28, -4],
			[34, 0],
		],
		'chest.tilt': [
			[0, 0],
			[5, 4],
			[10, -14],
			[13.6, -46],
			[17, -22],
			[22, 4],
			[28, 0],
		],
		'head.turn': [
			[0, 0],
			[4.6, -22],
			[7, -34],
			[9.4, -70],
			[12, -74],
			[14, -66],
			[17, -36],
			[21, 4],
			[26, 0],
		],
		'head.lean': [
			[0, 0],
			[5, 6],
			[13, 2],
			[22.4, 12],
			[29, -3],
			[35, 0],
		],
		'head.tilt': [
			[0, 0],
			[13, -8],
			[22, 2],
			[28, 0],
		],
		'footL.out': [
			[0, 6.6],
			[7, 3],
			[18, 3],
			[21.5, 8],
		],
		'footL.fwd': [
			[0, 0],
			[7, -7],
			[18, -7],
			[21.5, 6],
		],
		'footL.lift': [
			[0, 0],
			[21, 0],
			[36, 0],
		],
		'rollL.pitch': [
			[0, 0],
			[5, 8],
			[7, 26],
			[13, 30],
			[17, 24],
			[21.5, 4],
			[23, 0],
		],
		'rollL.yaw': [
			[0, 8],
			[7, 0],
			[18, 4],
			[21.5, 10],
		],
		'footR.out': [
			[0, 6.6],
			[10.4, 34],
			[12.8, 70],
			[14, 72],
			[16, 60],
			[18.4, 26],
			[20.5, 11],
		],
		'footR.fwd': [
			[0, 0],
			[8.2, -10],
			[10.4, -10],
			[12.8, 7],
			[14, 2],
			[16, -16],
			[18.4, -20],
			[20.5, -8],
		],
		'footR.lift': [
			[8.6, 14],
			[10.4, 52],
			[12.8, 108],
			[14, 109],
			[16, 76],
			[18.4, 24],
		],
		'rollR.pitch': [
			[0, 0],
			[6, 14],
			[8, 46],
			[10.4, 30],
			[12.8, -6],
			[14, -6],
			[17, 22],
			[20.5, 18],
			[22, 0],
		],
		'rollR.yaw': [
			[0, 8],
			[8, 0],
			[13, 0],
			[20.5, 10],
		],
		'rollR.bank': [
			[0, 0],
			[9, 0],
			[12.6, 72],
			[14.4, 72],
			[18, 14],
			[20.5, 0],
		],
		'armL.swing': [
			[0, 4],
			[5, 30],
			[9, 46],
			[13.4, 30],
			[19, -10],
			[24, 16],
			[30, -1],
			[36, 2],
		],
		'armL.out': [
			[0, 14],
			[5, 30],
			[9, 26],
			[13.4, 50],
			[18, 64],
			[24, 26],
			[31, 12],
		],
		'elbL.bend': [
			[0, 24],
			[5, 96],
			[9, 104],
			[13.6, 70],
			[19, 34],
			[25, 44],
			[32, 14],
		],
		'armR.swing': [
			[0, 4],
			[5, -40],
			[8.6, 34],
			[13.4, -24],
			[19, -34],
			[24, 6],
			[30, 3],
			[36, 2],
		],
		'armR.out': [
			[0, 14],
			[5, 36],
			[9, 24],
			[13.6, 60],
			[18, 70],
			[24, 28],
			[31, 12],
		],
		'elbR.bend': [
			[0, 24],
			[5, 78],
			[9, 98],
			[13.6, 22],
			[19, 26],
			[25, 40],
			[32, 14],
		],
		'hand.flex': [
			[0, 5],
			[14, 4],
			[20, -16],
			[25, 14],
			[31, 0],
			[36, 5],
		],
		'sh.up': [
			[0, 0],
			[5, 6],
			[13, 8],
			[22, -4],
			[29, 2],
			[35, 0],
		],
		'leglenR.upper': [
			[0, 0],
			[10.4, -3],
			[13, 6],
			[15.4, 0],
		],
		'leglenR.lower': [
			[0, 0],
			[10.4, -3],
			[13, 7],
			[15.4, 0],
		],
		'leglenL.upper': [
			[0, 0],
			[5, -3],
			[13, 2],
			[21.8, -3],
			[28, 0],
		],
		'leglenL.lower': [
			[0, 0],
			[5, -3],
			[13, 2],
			[21.8, -3],
			[28, 0],
		],
		'stretch.chest': [
			[0, 0],
			[5, -4],
			[13, 4],
			[22, -4.5],
			[28, 1.5],
			[33, 0],
		],
		'stretch.pelvis': [
			[0, 0],
			[5, -2],
			[13, 2],
			[22, -3],
			[28, 0],
		],
	},
	poses: [
		{ f: 0, fin: 'relax' },
		{ f: 5, fin: 'fist' },
		{ f: 22, fin: 'fist' },
		{ f: 31, fin: 'relax' },
	],
});

// Dodge: gone before you see her crouch
move('dodge', {
	...act,
	len: 26,
	fade: 0.05,
	air: 1,
	clear: 0,
	hang: 0.3,
	mark: { 0: 'stand', 2: 'coil', 5: 'dash', 9: 'catch', 14: 'low', 20: 'up' },
	plant: {
		L: [
			[0, 3.9],
			[14.6, 26.5],
		],
		R: [
			[0, 2],
			[8.6, 26.5],
		],
	},
	tracks: {
		'root.fwd': [
			[0, 0],
			[1.4, 1],
			[3, 22],
			[5, 92],
			[7, 158],
			[9, 200],
			[11.5, 226],
			[15, 238],
			[19, 242],
			[26, 242],
		],
		'hips.up': [
			[0, -1],
			[2, -20],
			[5.4, -19],
			[9.6, -26],
			[13.4, -24],
			[20, 0.2],
			[23.4, -1.4],
			[26, -0.7],
		],
		'hips.fwd': [
			[0, 0],
			[2, 4],
			[6, 0],
			[9.6, -9],
			[14, -4],
			[20, 1],
			[25, 0],
		],
		'pelvis.lean': [
			[0, 0],
			[2, 34],
			[6, 38],
			[10, 14],
			[14, 22],
			[20.6, -2],
			[25, 0],
		],
		'pelvis.turn': [
			[0, 0],
			[5, 12],
			[10, 10],
			[17, -2],
			[22, 0],
		],
		'chest.lean': [
			[0, 0],
			[2, 44],
			[6, 52],
			[10, 18],
			[13.6, 34],
			[20.6, -5],
			[25.6, 0],
		],
		'chest.turn': [
			[0, 0],
			[5, -16],
			[10, 12],
			[16, -6],
			[22, 0],
		],
		'head.lean': [
			[0, 0],
			[2.4, 14],
			[6, 6],
			[10.4, 4],
			[14.6, 18],
			[21.4, -4],
			[26, 0],
		],
		'footL.fwd': [
			[0, 0],
			[6.4, -58],
			[10.4, -38],
			[14.6, -4],
		],
		'footL.out': [
			[0, 6.6],
			[14.6, 8],
		],
		'footL.lift': [
			[6.6, 12],
			[10.4, 10],
		],
		'rollL.pitch': [
			[0, 0],
			[2, 14],
			[3.9, 52],
			[6.8, 78],
			[10.4, 54],
			[14.6, 16],
			[16.4, 0],
		],
		'rollL.yaw': [[0, 8]],
		'footR.fwd': [
			[0, 0],
			[4.4, 26],
			[6.8, 42],
			[8.6, 40],
		],
		'footR.out': [
			[0, 6.6],
			[8.6, 7],
		],
		'footR.lift': [
			[3.6, 9],
			[6.8, 8],
		],
		'rollR.pitch': [
			[0, 0],
			[2, 30],
			[3.6, 30],
			[6.4, -6],
			[8.6, -18],
			[10, -5],
			[11.2, 0],
		],
		'rollR.yaw': [[0, 8]],
		'arm.swing': [
			[0, 0],
			[2.4, -30],
			[6, -84],
			[10, -70],
			[14.4, 34],
			[20.4, -6],
			[25.6, 2],
		],
		'armL.out': [
			[0, 14],
			[6, 30],
			[10.4, 40],
			[15, 24],
			[21, 13],
		],
		'armR.out': [
			[0, 14],
			[6, 22],
			[10.4, 48],
			[15, 26],
			[21, 13],
		],
		'elb.bend': [
			[0, 20],
			[3, 30],
			[6.4, 10],
			[11, 34],
			[15.4, 44],
			[22, 13],
		],
		'hand.flex': [
			[0, 5],
			[6.4, -26],
			[12, 10],
			[17, 14],
			[23, 2],
			[26, 5],
		],
		'sh.fwd': [
			[0, 0],
			[6, -14],
			[14, 4],
			[21, 0],
		],
		'leglenL.upper': [
			[0, 0],
			[2, -3],
			[4.4, 7],
			[8, 2],
			[12, 0],
		],
		'leglenL.lower': [
			[0, 0],
			[2, -3],
			[4.4, 7],
			[8, 2],
			[12, 0],
		],
		'stretch.chest': [
			[0, 0],
			[2, -4],
			[5, 7],
			[10, -4],
			[14, -2],
			[20, 1],
			[25, 0],
		],
		'stretch.pelvis': [
			[0, 0],
			[5, 4],
			[10, -3],
			[18, 0],
		],
	},
	poses: [
		{ f: 0, fin: 'relax' },
		{ f: 5, fin: 'flat' },
		{ f: 12, fin: 'open' },
		{ f: 21, fin: 'relax' },
	],
});
// Hop back: the hips go first and the face stays on whatever she is getting away from
move('dodge-back', {
	...act,
	len: 28,
	fade: 0.05,
	air: 1,
	clear: 0,
	mark: { 0: 'stand', 2: 'coil', 5: 'away', 9: 'catch', 13: 'low', 21: 'up' },
	plant: {
		L: [
			[0, 3.4],
			[11, 15.6],
			[20.4, 28.5],
		],
		R: [
			[0, 2.6],
			[8.4, 28.5],
		],
	},
	tracks: {
		'root.fwd': [
			[0, 0],
			[1.6, 1],
			[3.4, -20],
			[6, -92],
			[8.4, -140],
			[11, -160],
			[15, -170],
			[20, -172],
			[28, -172],
		],
		'hips.up': [
			[0, -1],
			[2, -15],
			[5.6, -7],
			[9.4, -22],
			[13, -27],
			[21, 0.2],
			[25, -1.3],
			[28, -0.7],
		],
		'hips.fwd': [
			[0, 0],
			[2, -4],
			[6, -4],
			[10, 4],
			[14, -2],
			[21, 1],
			[26, 0],
		],
		'pelvis.lean': [
			[0, 0],
			[2, 16],
			[5.4, -6],
			[9, 20],
			[13, 34],
			[21.6, -2],
			[27, 0],
		],
		'pelvis.turn': [
			[0, 0],
			[6, -14],
			[13, -20],
			[21, 0],
		],
		'chest.lean': [
			[0, 0],
			[2, 18],
			[5.4, -4],
			[9, 26],
			[13.4, 46],
			[21.6, -5],
			[27, 0],
		],
		'chest.turn': [
			[0, 0],
			[6, -10],
			[13, -24],
			[21.6, 3],
			[27, 0],
		],
		'head.lean': [
			[0, 0],
			[2.4, 2],
			[6, 8],
			[13.6, 0],
			[22.4, -4],
			[28, 0],
		],
		'head.turn': [
			[0, 0],
			[6, 4],
			[13, 6],
			[21, 0],
		],
		'footL.fwd': [
			[0, 0],
			[6, 34],
			[8.6, 34],
			[11, 30],
			[18, 24],
			[20.4, 4],
		],
		'footL.out': [
			[0, 6.6],
			[11, 9],
			[20.4, 7],
		],
		'footL.lift': [
			[5, 7],
			[8.4, 5],
			[18, 4],
		],
		'rollL.pitch': [
			[0, 0],
			[2, 8],
			[3.4, 40],
			[5.6, 24],
			[8.6, -14],
			[11, -8],
			[12.6, 0],
			[14, 4],
			[15.8, 34],
			[18, 26],
			[20.4, 4],
			[21.4, 0],
		],
		'rollL.yaw': [
			[0, 8],
			[11, 14],
			[20.4, 8],
		],
		'footR.fwd': [
			[0, 0],
			[5.6, -16],
			[8.4, -24],
		],
		'footR.out': [
			[0, 6.6],
			[8.4, 13],
		],
		'footR.lift': [[5, 9]],
		'rollR.pitch': [
			[0, 0],
			[2.6, 34],
			[5.4, 40],
			[8.4, 34],
			[11, 24],
			[15, 26],
			[19, 8],
			[21, 0],
		],
		'rollR.yaw': [
			[0, 8],
			[8.4, 26],
		],
		'armL.swing': [
			[0, 2],
			[2.4, -14],
			[6, 62],
			[10, 70],
			[15, 36],
			[22, -4],
			[27, 2],
		],
		'armL.out': [
			[0, 14],
			[6, 34],
			[12, 30],
			[22, 13],
		],
		'elbL.bend': [
			[0, 20],
			[6, 40],
			[12, 74],
			[22, 13],
		],
		'armR.swing': [
			[0, 2],
			[2.4, -14],
			[6, 40],
			[10, 30],
			[13, 34],
			[16, 26],
			[22, -6],
			[27, 2],
		],
		'armR.out': [
			[0, 14],
			[6, 60],
			[10, 40],
			[14, 24],
			[22, 13],
		],
		'elbR.bend': [
			[0, 20],
			[6, 30],
			[13, 8],
			[17, 16],
			[23, 14],
		],
		'hand.flex': [
			[0, 5],
			[6, -18],
			[13, -20],
			[20, 14],
			[25, 2],
			[28, 5],
		],
		'stretch.chest': [
			[0, 0],
			[2, -4],
			[5.4, 5],
			[9.6, -4],
			[14, -3],
			[21, 1.5],
			[26, 0],
		],
		'leglen.upper': [
			[0, 0],
			[2, -3],
			[3.6, 5],
			[8, 0],
			[10, -3],
			[16, 0],
		],
		'leglen.lower': [
			[0, 0],
			[2, -3],
			[3.6, 5],
			[8, 0],
			[10, -3],
			[16, 0],
		],
	},
	poses: [
		{ f: 0, fin: 'relax' },
		{ f: 5, fin: 'open' },
		{ f: 14, fin: 'open' },
		{ f: 21, fin: 'relax' },
	],
});

// Landing into a run: the left leg swallows the drop and the stride goes straight on
const landRun = n => {
	const f = join(n, 0, 8, t => t + 8, 0.4);
	const l = join(n, 5, 8, t => t, 0.4);
	const v = V(n);
	const pit = pitch(n);
	const half = k => Array.from({ length: 17 }, (_, i) => [i / 2, k(i / 2)]);
	return passage(n, {
		len: 8,
		show: [
			[0, 0.5],
			[4, 0.9],
			[8, 1],
		],
		way: t => v * t,
		air: 1,
		mark: { 0: 'touch', 2: 'squash', 5: 'push', 8: 'run' },
		over: {
			'hips.up': [
				[0, 1],
				[2, -13],
				[4.8, -3],
				[7, 0],
			],
			'chest.lean': [
				[0, -4],
				[2.4, 12],
				[6, 0],
			],
			'pelvis.lean': [
				[0, 0],
				[2.2, 10],
				[6, 0],
			],
			'head.lean': [
				[0, 8],
				[3, 6],
				[7, 0],
			],
			'arm.out': [
				[0, 40],
				[3, 24],
				[7.4, 0],
			],
			'arm.swing': [
				[0, 20],
				[3, -10],
				[7, 0],
			],
			'elb.bend': [
				[0, -30],
				[6, 0],
			],
			'stretch.chest': [
				[0, 2],
				[2, -5],
				[6, 1],
				[8, 0],
			],
		},
		feet: {
			'footL.fwd': [[0, reach(n)], ...l(2)],
			'footL.out': [[0, gap(n)], ...l(0)],
			'footL.lift': l(1),
			'rollL.pitch': half(t => (t ? pit(t) : 14)),
			'rollL.yaw': [[0, toes(n)]],
			'footR.fwd': f(2),
			'footR.out': f(0),
			'footR.lift': f(1),
			'rollR.pitch': half(t => pit(t + 8)),
			'rollR.yaw': [[0, toes(n)]],
		},
		plant: { L: [[0, 4.7]], R: [[8, 8.5]] },
	});
};

const aboutRun = (n, right) => {
	const v = V(n);
	const c = reach(n);
	const pit = pitch(n);
	const T = 11;
	const D = 9;
	const out = t => v * (Math.max(0, t) - T * area(t / T)) - v * D * area((t - 11) / D);
	const on = join(n, 0, 1.6, t => t + 8, 0.4);
	const off = join(n, 22.6, 24, t => t - 16, 0.35);
	const turn = [
		[0, 0],
		[5, 0],
		[7.4, 26],
		[10, 112],
		[12.4, 166],
		[14.4, 184],
		[17, 180],
		[24, 180],
	];
	return passage(n, {
		right,
		catch: 1,
		len: 24,
		show: [
			[0, 1],
			[4, 0.7],
			[8, 0.15],
			[13, 0.2],
			[18, 1],
			[24, 1],
		],
		way: out,
		turn,
		air: 1,
		mark: { 0: 'contact', 6: 'brake', 9: 'whip', 12: 'open', 17: 'push', 24: 'run' },
		over: {
			'hips.up': [
				[0, 0],
				[4, -4.4],
				[6.4, -11.4],
				[9.4, -19.6],
				[12.4, -19],
				[16.6, -6],
				[20.6, -2.8],
				[23.4, -0.6],
				[24, 0],
			],
			'hips.fwd': [
				[0, 0],
				[6.4, -8],
				[10, -5],
				[14, 6],
				[19, 0],
			],
			'hips.side': [
				[0, 0],
				[9, 4],
				[14, 1],
				[19, 0],
			],
			'pelvis.lean': [
				[0, 0],
				[5.4, -12],
				[9, 6],
				[13, 16],
				[19, 0],
			],
			'pelvis.tilt': [
				[0, 0],
				[8.6, -10],
				[13, -4],
				[18, 0],
			],
			'chest.lean': [
				[0, 0],
				[5.4, -20],
				[9, 8],
				[13.6, 24],
				[19, 2],
				[24, 0],
			],
			'chest.turn': [
				[0, 0],
				[5.4, -10],
				[8.4, 26],
				[12, 16],
				[16, -8],
				[21, 0],
			],
			'chest.tilt': [
				[0, 0],
				[8.6, -14],
				[13, -4],
				[18, 0],
			],
			'head.turn': [
				[0, 0],
				[4.6, 10],
				[7.4, 58],
				[10, 44],
				[13, 10],
				[17, -4],
				[21, 0],
			],
			'head.lean': [
				[0, 0],
				[8, 4],
				[13, 2],
				[18, 0],
			],
			'arm.out': [
				[0, 0],
				[7.6, 40],
				[12, 34],
				[18, 0],
			],
			'arm.swing': [
				[0, 0],
				[6.6, 14],
				[11, -20],
				[17, 0],
			],
			'elb.bend': [
				[0, 0],
				[9, -14],
				[16, 0],
			],
			'stretch.chest': [
				[0, 0],
				[8.6, -4],
				[14, 3],
				[19, 0],
			],
		},
		feet: {
			'footL.fwd': [[0, c], [8, -30], [12, 29], ...off(2)],
			'footL.out': [[0, gap(n)], [8, 12], [12, 5], ...off(0)],
			'footL.lift': [[7, 7], [10, 6], ...off(1)],
			'rollL.pitch': [
				[0, pit(0)],
				[1, 0],
				[2.4, 4],
				[4.7, 56],
				[7, 60],
				[10, 20],
				[12, -8],
				[13.4, 0],
				[16.8, 6],
				[19, 34],
				...Array.from({ length: 11 }, (_, i) => [20.7 + i * 0.33, pit(4.7 + i * 0.33)]),
			],
			'rollL.yaw': [
				[0, toes(n)],
				[12, 22],
			],
			'footR.fwd': [...on(2), [4.4, 9], [6.4, 21], [17.8, -52], [21, 6], [24, c]],
			'footR.out': [...on(0), [6.4, 6], [20, 6], [24, gap(n)]],
			'footR.lift': [...on(1), [4.2, 12], [5.6, 5], [18.4, 12], [21.6, 11]],
			'rollR.pitch': [
				[0, pit(8)],
				[0.8, pit(8.8)],
				[1.6, pit(9.6)],
				[4, 26],
				[5.6, -2],
				[6.4, -9],
				[8, 0],
				[12, 4],
				[14.4, 34],
				[15.8, 54],
				[18.4, 74],
				[21.8, 14],
				[23.4, -8],
				[24, pit(0)],
			],
			'rollR.yaw': [
				[0, toes(n)],
				[6.4, -46],
				[18, 0],
				[24, toes(n)],
			],
		},
		plant: {
			L: [
				[0, 4.7],
				[12, 20.7],
			],
			R: [
				[6.4, 15.6],
				[24, 24.5],
			],
		},
	});
};
for (const p of ['', '-cool', '-cheerful', '-shy', '-grumpy', '-sleepy', '-proud', '-chaotic', '-elegant']) {
	const n = 'run' + p;
	const info = { loop: 0, mode: 'action', air: 1 };
	later('jump-land' + p + '-run', { ...info, fade: 0.06 }, () => landRun(n));
	later('about-run' + p, { ...info, fade: 0.08 }, () => aboutRun(n));
	later('about-run' + p + '-r', { ...info, fade: 0.08 }, () => aboutRun(n, 1));
}

const MANNER = {
	cool: {
		tempo: 0.92,
		size: 0.6,
		arm: 0.28,
		hold: [null, 'pockets'],
		pocket: 1,
		fin: 'relax',
		air: [[7, 26, 13], [7, 10, -10], 26, 50],
	},
	cheerful: {
		tempo: 1.04,
		size: 1.02,
		fin: { open: 0.6, relax: 0.4 },
		air: [[8, 38, -20], [8, 43, -27], 82, 88, [150, 50], [150, 50], 14],
	}, // heels up behind, both arms in the sky
	shy: {
		tempo: 1.06,
		size: 0.6,
		hold: ['clutch', 'clutchR'],
		fin: { fist: 0.6, relax: 0.4 },
		air: [[4.4, 27, 5], [4.4, 24, -1], 40, 46],
	}, // small and closed
	grumpy: {
		tempo: 1.08,
		size: 0.85,
		fin: 'fist',
		air: [[9, 42, 14], [9, 39, 9], 6, 8, [-16, 40], [-10, 42], 84],
	}, // knees up, ready to stamp
	sleepy: {
		tempo: 0.86,
		size: 0.55,
		fin: 'relax',
		air: [[6, 9, 4], [6, 5, -6], 48, 52, [30, 56], [16, 62], 20],
	}, // hangs there like washing
	proud: {
		tempo: 0.94,
		size: 0.85,
		fin: 'fist',
		air: [[6, 52, 25], [6, 7, -13], 28, 62, [168, 20], [-24, 34], 22],
	}, // one knee and one fist
	chaotic: {
		tempo: 1.05,
		size: 1.08,
		fin: { open: 0.7, claw: 0.3 },
		air: [[35, 31, 5], [33, 26, -4], 18, 22, [118, 84], [24, 96], 10],
	}, // a star
	elegant: {
		tempo: 0.93,
		size: 0.8,
		fin: { open: 0.5, relax: 0.5 },
		air: [[4, 34, 36], [4, 29, -38], 58, 80, [44, 70], [-30, 74], 18],
	},
}; // a leap
const POSTURE = /^(spine\.|chest\.lean|head\.(lean|tilt)|sh\.|pelvis\.lean|elb\.roll|arm\.(out|twist))/;
const SIZED = /^(chest|head|arm|sh|hand|pelvis|hips\.side|elb\.bend)/;
const plain = n => n.replace(/[LR](?=\.|$)/, '');
export const own = (base, who, show) => {
	const D = ready(base);
	const W = moves['walk-' + who];
	const M = MANNER[who];
	const N = moves.walk;
	const half = W.len;
	const tracks = {};
	const grid = [
		...new Set([
			...Array.from({ length: D.len * 2 + 1 }, (_, i) => i / 2),
			...Object.values(D.ch).flatMap(K => K.map(k => k[0])),
		]),
	]
		.filter(f => f <= D.len)
		.sort((a, b) => a - b);
	const w = curve(show, D.len);
	const middle = (X, n) => {
		const K = X.ch[n];
		if (!K) return REST[plain(n)] ?? 0;
		const c = curve(K, half, 1);
		let v = 0;
		for (let i = 0; i < 24; i++) v += c(i);
		return v / 24;
	};
	for (const n of new Set([...Object.keys(D.ch), ...Object.keys(W.ch)])) {
		const p = plain(n);
		const K = D.ch[n];
		const r = REST[p] ?? 0;
		if (/^(foot|roll|root|knee|toe|reach|fin|leglen|stretch|hips\.(up|fwd))/.test(p) && p !== 'hips.up')
			continue;
		if (K && typeof K[0][1] !== 'number') continue;
		const lean = POSTURE.test(p) ? (middle(W, n) - middle(N, n)) * 0.8 : 0;
		const still = stance(who)[p] || 0;
		const size =
			p === 'hips.up' ? (1 + M.size) / 2 : p === 'arm.swing' ? (M.arm ?? M.size) : SIZED.test(p) ? M.size : 1;
		if (!K && Math.abs(lean) < 0.3 && !still) continue;
		const c = K ? curve(K, D.len) : () => r;
		tracks[n] = grid.map(f => {
			const d = c(f) - r;
			return [f, r + (p === 'hips.up' && d > 0 ? d : d * size) + lean * w(f) + still * (1 - w(f))];
		});
	}
	if (base === 'jump-air') {
		const [L, R, pl, pr, al, ar, elb] = M.air;
		const top = (n, v) => {
			tracks[n] = tracks[n]
				? [tracks[n][0], [10, v], tracks[n][tracks[n].length - 1]]
				: D.ch[n].map(k => (k[0] === 10 ? [10, v] : k));
		};
		for (const [s, F, p] of [
			['L', L, pl],
			['R', R, pr],
		]) {
			['out', 'lift', 'fwd'].forEach((c, i) => top(`foot${s}.${c}`, F[i]));
			top(`roll${s}.pitch`, p);
		}
		if (al)
			for (const [s, A] of [
				['L', al],
				['R', ar],
			]) {
				top(`arm${s}.swing`, A[0]);
				top(`arm${s}.out`, A[1]);
				top(`elb${s}.bend`, elb);
			}
	}
	return {
		from: base,
		scale: { fps: M.tempo },
		tracks,
		...(M.pocket ? { pocket: ['R'] } : {}),
		poses: [
			{
				f: 0,
				fin: M.fin,
				...(M.hold?.[0] ? { reachL: M.hold[0] } : {}),
				...(M.hold?.[1] ? { reachR: M.hold[1] } : {}),
			},
		],
	};
};
for (const who in MANNER) {
	const act = { loop: 0, mode: 'action' };
	const pocket = MANNER[who].pocket ? ['R'] : undefined;
	later('jump-start-' + who, { ...act, air: 1, fade: 0.08, pocket }, () =>
		own('jump-start', who, [
			[0, 0],
			[3, 1],
			[8, 1],
		]),
	);
	later('jump-air-' + who, { ...act, air: 1, fade: 0.12, pocket }, () => own('jump-air', who, [[0, 1]]));
	later('jump-land-' + who, { ...act, fade: 0.06, pocket }, () =>
		own('jump-land', who, [
			[0, 1],
			[8, 0.8],
			[19, 0],
			[26, 0],
		]),
	);
	for (const [t, len] of [
		['l', 24],
		['r', 24],
		['back', 30],
	])
		later(`turn-${t}-${who}`, { ...act, fade: 0.12, pocket }, () =>
			own('turn-' + t, who, [
				[0, 0],
				[len / 3, 0.5],
				[len * 0.75, 0],
				[len, 0],
			]),
		);
}
