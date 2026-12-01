// Grille spatiale pour trouver vite les unités proches (utile quand il y en aura beaucoup).
export class SpatialGrid {
  constructor(cell = 32) {
    this.cell = cell;
    this.cells = new Map();
  }

  key(cx, cy) { return (cy + 1024) * 4096 + (cx + 1024); }

  rebuild(units) {
    for (const arr of this.cells.values()) arr.length = 0;
    for (const u of units) {
      if (!u.alive) continue;
      const k = this.key(Math.floor(u.x / this.cell), Math.floor(u.y / this.cell));
      let arr = this.cells.get(k);
      if (!arr) { arr = []; this.cells.set(k, arr); }
      arr.push(u);
    }
  }

  query(x, y, r, out = []) {
    out.length = 0;
    const c = this.cell;
    const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
    const y0 = Math.floor((y - r) / c), y1 = Math.floor((y + r) / c);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const arr = this.cells.get(this.key(cx, cy));
        if (arr) for (const u of arr) out.push(u);
      }
    }
    return out;
  }
}
