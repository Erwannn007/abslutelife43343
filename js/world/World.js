// Le monde : une grille de cases (type de sol). Positions des entités en tuiles.
export class World {
  constructor(w, h, seed) {
    this.w = w;
    this.h = h;
    this.seed = seed;
    this.tiles = new Uint8Array(w * h);
  }

  tile(tx, ty) { return this.tiles[ty * this.w + tx]; }
  setTile(tx, ty, id) { this.tiles[ty * this.w + tx] = id; }

  contains(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  clampEntity(e) {
    const m = 0.2;
    if (e.x < m) e.x = m; else if (e.x > this.w - m) e.x = this.w - m;
    if (e.y < m) e.y = m; else if (e.y > this.h - m) e.y = this.h - m;
  }
}
