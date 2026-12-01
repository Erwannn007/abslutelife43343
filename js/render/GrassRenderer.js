import { CONFIG } from '../config.js';
import { PixelArt } from './pixel.js';
import { mulberry32, hash2 } from '../core/rng.js';
import { TILES } from '../world/tiles.js';

// Touffes d'herbe animées par le vent.
// Chaque touffe a des images pré-calculées pour chaque inclinaison (-1..3) et
// une version "rafale" avec les pointes éclaircies.
const VARIANTS = 6;
const SWAY_MIN = -1, SWAY_MAX = 3;
const TW = 13, TH = 10, TAX = 6, TAY = 9;

const COL = {
  base: '#28562a', mid: '#3d7b37', tip: '#6eae4f',
  hlMid: '#5c9d45', hlTip: '#b6dd78',
};

function buildTuft(variant, sway, highlight) {
  const rnd = mulberry32(variant * 977 + 13);
  const art = new PixelArt(TW, TH);
  const blades = 3 + Math.floor(rnd() * 3);
  for (let b = 0; b < blades; b++) {
    const bx = TAX - 3 + Math.floor(rnd() * 7);
    const h = 3 + Math.floor(rnd() * 5);
    const lean = rnd() * 2 - 1;
    for (let k = 0; k < h; k++) {
      const t = h > 1 ? k / (h - 1) : 1;
      const off = Math.round(lean * t + sway * Math.pow(t, 1.6));
      let c = k === h - 1 ? COL.tip : k >= h * 0.5 ? COL.mid : COL.base;
      if (highlight) c = k === h - 1 ? COL.hlTip : k >= h * 0.5 ? COL.hlMid : COL.base;
      art.setRaw(bx + off, TAY - k, c);
    }
  }
  return art.toCanvas();
}

export class GrassRenderer {
  constructor(wind) {
    this.wind = wind;
    this.per = CONFIG.GRASS.tuftsPerTile;
    this.frames = [];
    for (let v = 0; v < VARIANTS; v++) {
      const row = [];
      for (let s = SWAY_MIN; s <= SWAY_MAX; s++) row.push([buildTuft(v, s, false), buildTuft(v, s, true)]);
      this.frames.push(row);
    }
  }

  // Positions des touffes pré-calculées par case : [dx, dy, variante + phase].
  setWorld(world) {
    this.world = world;
    const n = world.w * world.h * this.per;
    this.data = new Float32Array(n * 3);
    for (let ty = 0; ty < world.h; ty++) {
      for (let tx = 0; tx < world.w; tx++) {
        for (let i = 0; i < this.per; i++) {
          const o = ((ty * world.w + tx) * this.per + i) * 3;
          this.data[o] = 1 + Math.floor(hash2(tx * 7 + i, ty, 101) * 14);
          this.data[o + 1] = 3 + Math.floor(hash2(tx, ty * 7 + i, 202) * 13);
          this.data[o + 2] = Math.floor(hash2(tx + i * 31, ty, 303) * VARIANTS) + hash2(tx, ty + i, 404) * 0.99;
        }
      }
    }
  }

  drawRow(b, ty, tx0, tx1, t, density) {
    const w = this.world, T = CONFIG.TILE, data = this.data, per = this.per, wind = this.wind;
    for (let tx = tx0; tx <= tx1; tx++) {
      const ti = ty * w.w + tx;
      if (!TILES[w.tiles[ti]].tufts) continue;
      for (let i = 0; i < density; i++) {
        const o = (ti * per + i) * 3;
        const px = tx * T + data[o], py = ty * T + data[o + 1], vp = data[o + 2];
        const v = vp | 0;
        wind.sample(px, py, t, (vp - v) * 6.28);
        let s = Math.round(wind.sway);
        if (s < SWAY_MIN) s = SWAY_MIN; else if (s > SWAY_MAX) s = SWAY_MAX;
        b.drawImage(this.frames[v][s - SWAY_MIN][wind.gust > 0.32 ? 1 : 0], px - TAX, py - TAY);
      }
    }
  }
}
