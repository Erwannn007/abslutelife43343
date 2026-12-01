import { CONFIG } from '../config.js';
import { TILES, terrainNoise } from '../world/tiles.js';

// Le sol est peint pixel par pixel dans des "chunks" mis en cache (LRU),
// construits à la demande quand ils deviennent visibles.
export class TerrainRenderer {
  constructor(world) {
    this.world = world;
    this.size = CONFIG.TERRAIN.chunkTiles * CONFIG.TILE;
    this.cache = new Map();
    this.builds = 0;
  }

  draw(b, ix, iy, bw, bh) {
    this.builds = 0;
    const S = this.size, w = this.world;
    const cx0 = Math.max(0, Math.floor(ix / S)), cy0 = Math.max(0, Math.floor(iy / S));
    const cx1 = Math.min(Math.ceil(w.pxW / S) - 1, Math.floor((ix + bw) / S));
    const cy1 = Math.min(Math.ceil(w.pxH / S) - 1, Math.floor((iy + bh) / S));
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const c = this.get(cx, cy);
        if (c) b.drawImage(c, cx * S, cy * S);
        else {
          b.fillStyle = TILES[0].fallback;
          b.fillRect(cx * S, cy * S, Math.min(S, w.pxW - cx * S), Math.min(S, w.pxH - cy * S));
        }
      }
    }
  }

  get(cx, cy) {
    const key = cy * 4096 + cx;
    const c = this.cache.get(key);
    if (c) {
      this.cache.delete(key);
      this.cache.set(key, c);
      return c;
    }
    if (this.builds >= CONFIG.TERRAIN.buildsPerFrame) return null;
    this.builds++;
    const chunk = this.build(cx, cy);
    this.cache.set(key, chunk);
    if (this.cache.size > CONFIG.TERRAIN.cacheSize) this.cache.delete(this.cache.keys().next().value);
    return chunk;
  }

  build(cx, cy) {
    const S = this.size, w = this.world, T = CONFIG.TILE;
    const x0 = cx * S, y0 = cy * S;
    const cw = Math.min(S, w.pxW - x0), ch = Math.min(S, w.pxH - y0);
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(cw, ch);
    const d = img.data;
    let low = 0, mid = 0;
    for (let y = 0; y < ch; y++) {
      const gy = y0 + y, ty = (gy / T) | 0;
      for (let x = 0; x < cw; x++) {
        const gx = x0 + x;
        // bruits basse fréquence calculés par blocs (bien plus rapide)
        if ((x & 3) === 0) low = terrainNoise.low(gx, gy & ~3);
        if ((x & 1) === 0) mid = terrainNoise.mid(gx, gy & ~1);
        const tile = TILES[w.tiles[ty * w.w + ((gx / T) | 0)]];
        const c = tile.paint(gx, gy, low, mid);
        const i = (y * cw + x) * 4;
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }
}
