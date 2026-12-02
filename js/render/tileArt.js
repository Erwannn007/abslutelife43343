// Tuiles du sol (port de blockBuffer de BRAINLESS) : losange 32x16, grain par hash,
// et pour les bords du monde un bloc avec ses flancs de terre et la lèvre d'herbe.
import { makeBuffer, hash, ramp } from './raster.js';
import { TILE_W, TILE_H, rowSpan } from './iso.js';

const STONESIDE = ramp('#3f434b', '#575b64', '#6c717b', '#82878f');

export function tileBuffer(tile, v, sideH = 0) {
  const b = makeBuffer(TILE_W, TILE_H + sideH);
  const top = tile.top, seed = tile.id * 31 + v * 7;

  // flancs (seulement au bord du monde)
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
      b.set(x, r, top[s]);
    }
  }
  return Object.assign(b, { ox: 16, oy: 0 });
}
