// Tuiles du sol (port de blockBuffer de BRAINLESS) : losange 32x16, grain par hash,
// avec ses flancs (falaise de terre, sable ou roche) quand la case est en hauteur,
// et la lèvre d'herbe qui coule sur le flanc.
import { makeBuffer, hash, ramp } from './raster.js';
import { TILE_W, TILE_H, rowSpan } from './iso.js';

const STONESIDE = ramp('#3f434b', '#575b64', '#6c717b', '#82878f');

// ---- saisons (0 printemps, 1 été, 2 automne, 3 hiver) : le dessus des cases change de teinte
export const SNOW = ramp('#8e9ab4', '#bcc6da', '#dde4f0', '#fbfdff');
const SEASON_TOP = {
  grass: [ramp('#53963a', '#65ab45', '#7ec357', '#9bdb6c'), null, ramp('#76762e', '#8a8838', '#a29e48', '#bcb660'), SNOW],
  meadow: [ramp('#62a642', '#76ba4e', '#8ecd5e', '#ace074'), null, ramp('#867c34', '#9a9040', '#b2a852', '#cabe6a'), SNOW],
  forest: [null, null, ramp('#56542a', '#6a6430', '#827a3c', '#9c924e'), ramp('#7e8aa4', '#a6b0c8', '#ccd4e4', '#f2f6fc')],
};
const FLOWERS = [[255, 255, 255], [255, 220, 90], [240, 130, 170], [190, 150, 255]];
const LITTER = [[200, 90, 30], [220, 140, 40], [170, 50, 30], [230, 180, 60]];

function seasonTop(tile, season) {
  const S = SEASON_TOP[tile.key];
  return (S && S[season]) || tile.top;
}

export function tileBuffer(tile, v, sideH = 0, season = 1) {
  const b = makeBuffer(TILE_W, TILE_H + sideH);
  const top = seasonTop(tile, season), seed = tile.id * 31 + v * 7;
  const snowy = season === 3 && (tile.grassy || tile.key === 'stone');

  // flancs : hauteur de la case (+ bord du monde)
  for (let x = 0; x < TILE_W && sideH > 0; x++) {
    const edge = x < 16 ? 8 + (x >> 1) : 8 + ((31 - x) >> 1);
    const left = x < 16;
    for (let d = 1; d <= sideH; d++) {
      const y = edge + d;
      const r = hash(x, y, seed + 3);
      let c;
      if (tile.grassy && (d <= 2 || (d === 3 && hash(x, 0, seed) < 0.5))) c = top[left ? 1 : 0];
      else {
        let s = left ? 2 : 1;
        if (d % 8 === 0) s -= 1; // strates
        if (r < 0.12) s -= 1; else if (r > 0.94) s += 1;
        c = tile.grassy && r > 0.985 ? STONESIDE[2] : tile.side[Math.max(0, Math.min(3, s))];
      }
      b.set(x, y, c);
    }
  }
  // dessus
  for (let r = 0; r < 16; r++) {
    const [x0, x1] = rowSpan(r);
    for (let x = x0; x <= x1; x++) {
      const h = hash(x, r, seed);
      let s = 1;
      if (h < 0.13) s = 0; else if (h > 0.88) s = 2;
      if (tile.grassy && h > 0.972) { s = 3; b.set(x, r + 1, top[0]); }
      let col = top[s];
      if (season !== 1 && tile.grassy) {
        const f = hash(x, r, seed + 11);
        if (season === 0 && f < 0.035) col = FLOWERS[(hash(x, r, seed + 12) * 4) | 0];          // fleurs du printemps
        else if (season === 2 && f < (tile.dark ? 0.08 : 0.03)) col = LITTER[(hash(x, r, seed + 12) * 4) | 0]; // feuilles mortes
        else if (season === 3 && tile.dark && f < 0.06) col = [70, 84, 70];                       // aiguilles sur la neige
      } else if (snowy && hash(x >> 2, r >> 1, seed + 13) < 0.6) col = SNOW[Math.min(3, s + 1)];  // roche enneigée par plaques
      b.set(x, r, col);
    }
  }
  return Object.assign(b, { ox: 16, oy: 0 });
}

// Eau animée (4 images) : vaguelettes en sinus, comme BRAINLESS.
export function waterBuffer(tile, frame, v) {
  const C = tile.top, b = makeBuffer(TILE_W, TILE_H);
  for (let r = 0; r < 16; r++) {
    const [x0, x1] = rowSpan(r);
    for (let x = x0; x <= x1; x++) {
      const w = Math.sin(x * 0.45 + r * 1.3 + (frame * Math.PI) / 2 + v * 1.7) + Math.sin(x * 0.2 - r * 0.7 - (frame * Math.PI) / 2);
      let s = 1;
      if (w > 1.55) s = 3; else if (w > 1.05) s = 2; else if (w < -1.4) s = 0;
      b.set(x, r, C[s]);
    }
  }
  return Object.assign(b, { ox: 16, oy: 0 });
}
