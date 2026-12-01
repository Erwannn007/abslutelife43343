import { CONFIG } from '../config.js';

// Le monde : une grille de cases (type de sol) + dimensions en pixels.
export class World {
  constructor(w, h, seed) {
    this.w = w;
    this.h = h;
    this.seed = seed;
    this.tiles = new Uint8Array(w * h);
    this.pxW = w * CONFIG.TILE;
    this.pxH = h * CONFIG.TILE;
  }

  tile(tx, ty) { return this.tiles[ty * this.w + tx]; }
  setTile(tx, ty, id) { this.tiles[ty * this.w + tx] = id; }

  containsPx(x, y) { return x >= 0 && y >= 0 && x < this.pxW && y < this.pxH; }

  clampEntity(e) {
    if (e.x < 4) e.x = 4; else if (e.x > this.pxW - 4) e.x = this.pxW - 4;
    if (e.y < 6) e.y = 6; else if (e.y > this.pxH - 2) e.y = this.pxH - 2;
  }
}
