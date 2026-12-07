// Planche des sprites plats (js/render/flat/flatArt.js) en PNG, sans navigateur.
// usage : [STYLE=chibi] node tools/flatsheet.mjs <sortie.png> [peoples|civs|animals|anims] [zoom]
//  peoples : chaque peuple aux 8 niveaux + roi (TYPES=roman,orc : ces peuples seulement) ; levels : TYPE aux 8 niveaux, 4 poses ; civs : villageois ; animals : bêtes ;
//  anims : chaque animation image par image (TYPE=knight, LV=6, ANIMS=walk,attack…)
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { bakeFlat as bakeFlat0, FLAT_ANIMS, FW as FW0, FH as FH0 } from '../js/render/flat/flatArt.js';
import { bakeChibi, CW as CW0, CH as CH0 } from '../js/render/flat/chibiArt.js';
// STYLE=chibi : la même planche en sprites chibis (petite grille, agrandie ×CS en jeu)
const CHIBI = process.env.STYLE === 'chibi';
const bakeFlat = CHIBI ? bakeChibi : bakeFlat0, FW = CHIBI ? CW0 : FW0, FH = CHIBI ? CH0 : FH0;
import { C } from '../js/render/models/common.js';
import { ramp } from '../js/render/raster.js';
import { UNIT_TYPES } from '../js/entities/unitTypes.js';
import { FACTIONS } from '../js/entities/factions.js';

const [out, what = 'peoples', zoomArg] = process.argv.slice(2);
const Z = +(zoomArg || 4);
const ALL = Object.keys(UNIT_TYPES);
const TYPES = process.env.TYPES ? process.env.TYPES.split(',') : ALL;
const banner = (t) => ramp(...FACTIONS[UNIT_TYPES[t].faction].banner);
const cult = (t) => (UNIT_TYPES[t].civ ? UNIT_TYPES[t].civ.culture : null);
const rows = [];
const unit = (type, o) => ({ kind: 'unit', type, role: 'soldier', tier: 1, level: 1, job: null, fem: false, age: 'adult', crown: false, load: null, banner: banner(type), seed: 1, culture: cult(type), ...o });
if (what === 'peoples') {
  // chaque peuple : niveaux 1 à 8 au repos, puis le roi, un coup et la mort
  for (const t of TYPES) rows.push([1, 2, 3, 4, 5, 6, 7, 8].map((level) => [unit(t, { level }), 'idle', 0]).concat([[unit(t, { level: 4, crown: true }), 'idle', 0], [unit(t, { level: 5 }), 'attack', 1], [unit(t, { level: 3 }), 'die', 1]]));
} else if (what === 'levels') {
  // un peuple (TYPE), ses 8 niveaux : repos, marche, coup armé, coup porté
  const t = process.env.TYPE || 'roman';
  for (const [a, f] of [['idle', 0], ['walk', 0], ['attack', 0], ['attack', 1]]) rows.push([1, 2, 3, 4, 5, 6, 7, 8].map((level) => [unit(t, { level }), a, f]));
} else if (what === 'civs') {
  const jobs = [['lumberjack', 'chop', 0], ['miner', 'mine', 2], ['farmer', 'hoe', 1], ['builder', 'hammer', 1], ['fisher', 'fish', 0], ['gatherer', 'gather', 0], ['hunter', 'walk', 0], [null, 'carry', 1]];
  for (const t of TYPES) {
    const r = jobs.map(([job, a, f], i) => [unit(t, { role: 'civilian', job, fem: i % 3 === 2, seed: i, load: a === 'carry' ? 'wood' : null }), a, f]);
    r.push([unit(t, { role: 'civilian', fem: true, seed: 3 }), 'idle', 0], [unit(t, { role: 'civilian', age: 'child', seed: 2 }), 'play', 1], [unit(t, { role: 'civilian', age: 'elder', seed: 0 }), 'walk', 0], [unit(t, { role: 'slave', job: 'miner' }), 'mine', 1]);
    rows.push(r);
  }
} else if (what === 'animals') {
  const COAT = { deer: ramp('#4a2614', '#7a4424', '#a5653a', '#c98a58'), boar: ramp('#1e1612', '#3a2a20', '#56402e', '#735842'), wolf: ramp('#33363c', '#585c64', '#80858e', '#aab0b8'),
    dog: ramp('#4a2e14', '#7a4e24', '#a8743a', '#d09c5c'), sheep: ramp('#9a907c', '#c8bea6', '#e8e0cc', '#fffaee'), cow: ramp('#8a8478', '#bdb6a8', '#e2dccf', '#fbf7ee'),
    horse: ramp('#2e160c', '#552a14', '#7e4220', '#a65e32'), chicken: ramp('#5a3418', '#8a5428', '#b4763a', '#d89c58') };
  for (const sp of Object.keys(COAT)) {
    const a = (o) => ({ kind: 'animal', species: sp, coat: COAT[sp], coatIdx: 0, young: false, male: true, tame: false, ...o });
    rows.push([[a({}), 'idle', 0], [a({ male: false }), 'walk', 0], [a({}), 'walk', 2], [a({}), 'run', 0], [a({}), 'eat', 0], [a({}), 'attack', 1], [a({}), 'sleep', 0], [a({}), 'die', 1], [a({ young: true }), 'idle', 0], [a({ tame: true }), 'idle', 0]]);
  }
} else if (what === 'riders') {
  // cavaliers de chaque peuple cavalier (robes de cheval) + la Reine des fourmis et son Roi
  const HC = [ramp('#2e160c', '#552a14', '#7e4220', '#a65e32'), ramp('#101012', '#1e1e22', '#323238', '#4a4a52'), ramp('#9a907c', '#c8bea6', '#e8e0cc', '#fffaee')];
  for (const t of ['mongol', 'knight', 'samurai', 'roman', 'ottoman', 'egypt', 'undead']) {
    rows.push([[3, 'idle', 0], [5, 'walk', 0], [5, 'walk', 1], [6, 'attack', 0], [6, 'attack', 1], [8, 'idle', 0], [8, 'walk', 2]].map(([level, a, f], i) => [unit(t, { level, mount: HC[i % 3] }), a, f]));
  }
  const Q = unit('insect', { level: 6, fem: true, queen: true });
  rows.push([[Q, 'idle', 0], [Q, 'idle', 1], [Q, 'cheer', 1], [Q, 'attack', 1], [Q, 'hurt', 0], [Q, 'die', 1], [unit('insect', { level: 8 }), 'idle', 0], [unit('insect', { level: 8 }), 'attack', 1]]);
} else {
  const t = process.env.TYPE || 'knight';
  for (const a of (process.env.ANIMS || 'idle,walk,attack,cheer,hurt,die,chop,mine,hoe,carry,play').split(',')) {
    const d = unit(t, { level: +(process.env.LV || 6), role: process.env.CIV ? 'civilian' : 'soldier', job: { chop: 'lumberjack', mine: 'miner', hoe: 'farmer', hammer: 'builder', fish: 'fisher' }[a] || null, load: a === 'carry' ? 'stone' : null });
    rows.push(Array.from({ length: FLAT_ANIMS[a].frames }, (_, f) => [d, a, f]));
  }
}
const cols = Math.max(...rows.map((r) => r.length)), CW = FW * Z, CH = FH * Z;
const W = cols * CW, H = rows.length * CH, img = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) { const x = (i % W) / CW | 0, y = (i / W) / CH | 0; const g = (x + y) & 1 ? 118 : 104; img[i * 4] = g; img[i * 4 + 1] = g + 30; img[i * 4 + 2] = g - 30; img[i * 4 + 3] = 255; }
rows.forEach((r, ry) => r.forEach(([d, a, f], cx) => {
  const fr = bakeFlat(d, a)[f];
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const o = (y * FW + x) * 4; if (!fr.data[o + 3]) continue;
    for (let j = 0; j < Z; j++) for (let k = 0; k < Z; k++) { const p = ((ry * CH + y * Z + j) * W + cx * CW + x * Z + k) * 4; img[p] = fr.data[o]; img[p + 1] = fr.data[o + 1]; img[p + 2] = fr.data[o + 2]; }
  }
}));
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) img.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(out, W, H);
