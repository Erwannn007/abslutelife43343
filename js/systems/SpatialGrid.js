// Grille spatiale pour trouver vite les unités proches (des centaines de soldats sur iPhone).
// Cases de `cell` tuiles rangées à plat (tri par comptage à chaque pas) : aucune Map, aucune
// allocation pendant la partie, une requête ne lit que les cases qui touchent le cercle.
export class SpatialGrid {
  constructor(cell = 2) {
    this.cell = cell;
    this.cw = 0;
    this.ch = 0;
    this.head = null;    // premier individu de chaque case (-1 : vide)
    this.next = new Int32Array(256); // individu suivant de la même case
    this.touched = [];   // cases remplies au dernier passage (vidées au suivant)
    this.items = [];
    this.n = 0;
  }

  resize(w, h) {
    this.cw = Math.ceil(w / this.cell) + 1;
    this.ch = Math.ceil(h / this.cell) + 1;
    this.head = new Int32Array(this.cw * this.ch).fill(-1);
    this.touched.length = 0;
    this.items.length = 0;
    this.n = 0;
  }

  cellOf(x, y) {
    let cx = (x / this.cell) | 0, cy = (y / this.cell) | 0;
    if (cx < 0) cx = 0; else if (cx >= this.cw) cx = this.cw - 1;
    if (cy < 0) cy = 0; else if (cy >= this.ch) cy = this.ch - 1;
    return cy * this.cw + cx;
  }

  // listes chaînées par case : le temps ne dépend que du nombre d'individus, pas de la taille
  // du monde (l'Europe immense a 40 000 cases)
  rebuild(units) {
    if (!this.head) return;
    const Hd = this.head, T = this.touched, items = this.items;
    for (let i = 0; i < T.length; i++) Hd[T[i]] = -1;
    T.length = 0;
    if (this.next.length < units.length) this.next = new Int32Array(units.length * 2);
    const Nx = this.next;
    let n = 0;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u.alive || u.aboard) { u._gc = -1; continue; } // à bord d'un navire : hors d'atteinte
      const c = (u._gc = this.cellOf(u.x, u.y));
      if (Hd[c] === -1) T.push(c);
      items[n] = u;
      Nx[n] = Hd[c];
      Hd[c] = n++;
    }
    items.length = n;
    this.n = n;
  }

  query(x, y, r, out = []) {
    out.length = 0;
    if (!this.head) return out;
    const c = this.cell, Hd = this.head, Nx = this.next, items = this.items, cw = this.cw;
    let x0 = ((x - r) / c) | 0, x1 = ((x + r) / c) | 0, y0 = ((y - r) / c) | 0, y1 = ((y + r) / c) | 0;
    if (x - r < 0) x0 = 0;
    if (y - r < 0) y0 = 0;
    if (x1 >= cw) x1 = cw - 1;
    if (y1 >= this.ch) y1 = this.ch - 1;
    for (let cy = y0; cy <= y1; cy++) {
      const row = cy * cw;
      for (let cx = x0; cx <= x1; cx++) for (let j = Hd[row + cx]; j !== -1; j = Nx[j]) out.push(items[j]);
    }
    return out;
  }
}
