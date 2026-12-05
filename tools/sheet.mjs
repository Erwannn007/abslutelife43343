// Planche de sprites en PNG, sans navigateur (le moteur raster.js est du JS pur).
// usage : node tools/sheet.mjs <modèle> <sortie.png> [anims séparées par des virgules]
//  CIVS=west|east : villageois (métiers, femme, enfant, ancien) ; SLAVES=1 : en esclaves
//  - sans anims : les 8 niveaux, de face et de profil
//  - avec anims : chaque anim image par image, au niveau AL (8), direction D (1)
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { renderModel } from '../js/render/raster.js';
import { MODELS } from '../js/render/models/index.js';

const [name, out, animList] = process.argv.slice(2);
const M = MODELS[name];
const W = 112, H = 112, OX = 56, OY = 90, S = +(process.env.S || 4);
// cadrage autour du personnage
const CW = +(process.env.CW || 60), CH = +(process.env.CH || 70), X0 = OX - CW / 2, Y0 = OY - CH + 8;
const facing = (k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
const cells = [];
if (process.env.CIVS) {
  // villageois : chaque métier au travail, puis une femme, un enfant, un ancien
  const culture = process.env.CIVS === 'east' ? 'east' : 'west';
  const rows = [
    ['lumberjack', 'male', 'adult', 'chop'], ['miner', 'male', 'adult', 'mine'], ['farmer', 'female', 'adult', 'hoe'],
    ['fisher', 'male', 'adult', 'fish'], ['builder', 'male', 'adult', 'hammer'], ['gatherer', 'female', 'adult', 'gather'],
    ['gatherer', 'female', 'adult', 'idle'], ['none', 'male', 'child', 'play'], ['none', 'male', 'elder', 'walk'],
  ];
  rows.forEach(([job, sex, age, anim], row) => {
    let L = M.civLook({ sex, age, job, seed: row * 13 + 5, culture });
    const chains = !!process.env.SLAVES; // SLAVES=1 : les mêmes en esclaves (haillons, fers)
    if (chains && M.slaveLook) L = M.slaveLook({ ...L });
    for (const d of [2, 1, 0]) for (const t of [0.15, 0.5]) cells.push({ row, L, anim, t, d, fem: sex === 'female', chains, load: anim === 'idle' && row === 6 ? 'food' : null });
  });
} else if (!animList) {
  const only = process.env.LV ? process.env.LV.split(',').map(Number) : null;
  let row = 0;
  M.looks.forEach((L, i) => { if (only && !only.includes(i + 1)) return; for (const d of [2, 1, 0, 6]) cells.push({ row, L, anim: 'idle', t: 0, d }); row++; });
} else {
  animList.split(',').forEach((anim, row) => {
    const meta = M.anims[anim];
    for (let f = 0; f < meta.frames; f++) cells.push({ row, L: M.looks[(+process.env.AL || 8) - 1], anim, t: meta.once ? f / (meta.frames - 1) : f / meta.frames, d: +(process.env.D ?? 1) });
  });
}
const cols = Math.max(...Object.values(cells.reduce((a, c) => ((a[c.row] = (a[c.row] || 0) + 1), a), {})));
const rows = Math.max(...cells.map((c) => c.row)) + 1;
const IW = cols * CW * S, IH = rows * CH * S, img = Buffer.alloc(IW * IH * 4);
for (let i = 0; i < IW * IH; i++) { img[i * 4] = 120; img[i * 4 + 1] = 170; img[i * 4 + 2] = 90; img[i * 4 + 3] = 255; }
const colIdx = {};
for (const c of cells) {
  const col = (colIdx[c.row] = (colIdx[c.row] ?? -1) + 1);
  const P = M.pose(c.anim, c.t);
  if (process.env.V) { const [fem, ...scars] = process.env.V.split(','); P.V = { fem: fem === 'f', crown: scars.includes('crown'), scars: scars.filter((s) => s !== 'crown') }; }
  if (c.fem !== undefined) P.V = { fem: c.fem, scars: [], load: c.load, chains: c.chains };
  const buf = renderModel(M.parts(P, c.L), { w: W, h: H, ox: OX, oy: OY, facing: facing(c.d), scale: c.L.scale });
  for (let y = Y0; y < Y0 + CH; y++) for (let x = X0; x < X0 + CW; x++) {
    const o = (y * W + x) * 4;
    if (!buf.data[o + 3]) continue;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const X = col * CW * S + (x - X0) * S + sx, Y = c.row * CH * S + (y - Y0) * S + sy, q = (Y * IW + X) * 4;
      img[q] = buf.data[o]; img[q + 1] = buf.data[o + 1]; img[q + 2] = buf.data[o + 2];
    }
  }
}
// encodage PNG minimal
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const raw = Buffer.alloc((IW * 4 + 1) * IH);
for (let y = 0; y < IH; y++) img.copy(raw, y * (IW * 4 + 1) + 1, y * IW * 4, (y + 1) * IW * 4);
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(IW, 0); ihdr.writeUInt32BE(IH, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('ok', out, IW, 'x', IH);
