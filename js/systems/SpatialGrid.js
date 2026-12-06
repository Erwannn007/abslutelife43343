// Grille spatiale pour trouver vite les unités proches (des centaines de soldats sur iPhone).
// Cases de `cell` tuiles rangées à plat (tri par comptage à chaque pas) : aucune Map, aucune
// allocation pendant la partie, une requête ne lit que les cases qui touchent le cercle.
export class SpatialGrid {
  constructor(cell = 2) {
    this.cell = cell;
    this.cw = 0;
    this.ch = 0;
    this.start = null; // début de chaque case dans items (cw * ch + 1)
    this.fill = null;
    this.items = [];
    this.n = 0;
  }

  resize(w, h) {
    this.cw = Math.ceil(w / this.cell) + 1;
    this.ch = Math.ceil(h / this.cell) + 1;
    this.start = new Int32Array(this.cw * this.ch + 1);
    this.fill = new Int32Array(this.cw * this.ch);
    this.items.length = 0;
    this.n = 0;
  }

  cellOf(x, y) {
    let cx = (x / this.cell) | 0, cy = (y / this.cell) | 0;
    if (cx < 0) cx = 0; else if (cx >= this.cw) cx = this.cw - 1;
    if (cy < 0) cy = 0; else if (cy >= this.ch) cy = this.ch - 1;
    return cy * this.cw + cx;
  }

  rebuild(units) {
    if (!this.start) return;
    const S = this.start, F = this.fill, N = this.cw * this.ch;
    S.fill(0);
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u.alive || u.aboard) { u._gc = -1; continue; } // à bord d'un navire : hors d'atteinte
      const c = (u._gc = this.cellOf(u.x, u.y));
      S[c + 1]++;
    }
    for (let c = 0; c < N; c++) { S[c + 1] += S[c]; F[c] = S[c]; }
    const items = this.items;
    items.length = S[N];
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u._gc >= 0) items[F[u._gc]++] = u;
    }
    this.n = S[N];
  }

  query(x, y, r, out = []) {
    out.length = 0;
    if (!this.start) return out;
    const c = this.cell, S = this.start, items = this.items, cw = this.cw;
    let x0 = ((x - r) / c) | 0, x1 = ((x + r) / c) | 0, y0 = ((y - r) / c) | 0, y1 = ((y + r) / c) | 0;
    if (x - r < 0) x0 = 0;
    if (y - r < 0) y0 = 0;
    if (x1 >= cw) x1 = cw - 1;
    if (y1 >= this.ch) y1 = this.ch - 1;
    for (let cy = y0; cy <= y1; cy++) {
      const row = cy * cw;
      for (let cx = x0; cx <= x1; cx++) {
        const k = row + cx;
        for (let i = S[k], e = S[k + 1]; i < e; i++) out.push(items[i]);
      }
    }
    return out;
  }
}
