import { CONFIG } from '../config.js';
import { TILES } from '../world/tiles.js';
import { tileBuffer } from './tileArt.js';
import { hash } from './raster.js';

const N = 8;          // tuiles par côté de morceau
const CW = N * 32;    // largeur d'un morceau (px)
const CH = N * 16 + 24; // hauteur (+ place pour les flancs du bord)
const EDGE_H = 15;    // hauteur des flancs au bord du monde
const VARIANTS = 8;

function toCanvas(buf) {
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  c.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
  return c;
}

// Sol isométrique : tuiles pré-cuites assemblées en morceaux 8x8 mis en cache (LRU).
export class Terrain {
  constructor(world) {
    this.world = world;
    this.cache = new Map();
    this.tiles = TILES.map((t) => ({
      flat: Array.from({ length: VARIANTS }, (_, v) => toCanvas(tileBuffer(t, v))),
      edge: Array.from({ length: VARIANTS }, (_, v) => toCanvas(tileBuffer(t, v, EDGE_H))),
    }));
    this.ncx = Math.ceil(world.w / N);
    this.ncy = Math.ceil(world.h / N);
  }

  // Coin haut-gauche (px iso) du morceau (cx, cy).
  origin(cx, cy) {
    const i0 = cx * N, j0 = cy * N;
    return { x: (i0 - j0 - N) * 16, y: (i0 + j0) * 8 };
  }

  draw(b, left, top, bw, bh) {
    let builds = 0;
    const maxD = this.ncx + this.ncy - 2;
    for (let d = 0; d <= maxD; d++) {
      for (let cx = Math.max(0, d - this.ncy + 1); cx <= Math.min(this.ncx - 1, d); cx++) {
        const cy = d - cx, o = this.origin(cx, cy);
        if (o.x > left + bw || o.x + CW < left || o.y > top + bh || o.y + CH < top) continue;
        const key = cy * 4096 + cx;
        let c = this.cache.get(key);
        if (c) { this.cache.delete(key); this.cache.set(key, c); }
        else if (builds < CONFIG.TERRAIN.buildsPerFrame) {
          builds++;
          c = this.build(cx, cy);
          this.cache.set(key, c);
          if (this.cache.size > CONFIG.TERRAIN.cacheSize) this.cache.delete(this.cache.keys().next().value);
        }
        if (c) b.drawImage(c, o.x, o.y);
      }
    }
  }

  build(cx, cy) {
    const w = this.world, c = document.createElement('canvas');
    c.width = CW;
    c.height = CH;
    const ctx = c.getContext('2d');
    const o = this.origin(cx, cy);
    for (let d = 0; d <= 2 * (N - 1); d++) {
      for (let i = 0; i < N; i++) {
        const j = d - i;
        if (j < 0 || j >= N) continue;
        const tx = cx * N + i, ty = cy * N + j;
        if (tx >= w.w || ty >= w.h) continue;
        const set = this.tiles[w.tile(tx, ty)];
        const v = (hash(tx, ty, w.seed) * VARIANTS) | 0;
        const img = tx === w.w - 1 || ty === w.h - 1 ? set.edge[v] : set.flat[v];
        ctx.drawImage(img, (tx - ty) * 16 - 16 - o.x, (tx + ty) * 8 - o.y);
      }
    }
    return c;
  }
}
