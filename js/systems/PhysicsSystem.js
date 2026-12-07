import { CONFIG } from '../config.js';

// Les unités se repoussent pour ne pas se superposer.
// On parcourt directement les cases de la grille spatiale (déjà remplie à ce pas) : chaque
// paire de voisins n'est vue qu'une fois (sa case, puis la moitié des cases voisines), sans
// aucune requête ni tableau intermédiaire (des milliers d'individus serrés dans les villages).
export class PhysicsSystem {
  constructor(game) {
    this.game = game;
  }

  update() {
    const R = CONFIG.UNITS.separation, grid = this.game.grid;
    if (!grid.head || grid.cell < R) return;
    const Hd = grid.head, Nx = grid.next, items = grid.items, T = grid.touched, cw = grid.cw, ch = grid.ch;
    for (let t = 0; t < T.length; t++) {
      const c = T[t], cx = c % cw, cy = (c / cw) | 0;
      for (let i = Hd[c]; i !== -1; i = Nx[i]) {
        const u = items[i];
        if (u.z > 0) continue;
        // même case : les suivants de la liste ; puis les cases voisines droite, et la rangée du dessous
        for (let j = Nx[i]; j !== -1; j = Nx[j]) this.pair(u, items[j], R);
        if (cx + 1 < cw) for (let j = Hd[c + 1]; j !== -1; j = Nx[j]) this.pair(u, items[j], R);
        if (cy + 1 < ch) {
          const d = c + cw;
          if (cx > 0) for (let j = Hd[d - 1]; j !== -1; j = Nx[j]) this.pair(u, items[j], R);
          for (let j = Hd[d]; j !== -1; j = Nx[j]) this.pair(u, items[j], R);
          if (cx + 1 < cw) for (let j = Hd[d + 1]; j !== -1; j = Nx[j]) this.pair(u, items[j], R);
        }
      }
    }
  }

  pair(u, o, R) {
    if (o.z > 0) return;
    let dx = o.x - u.x, dy = o.y - u.y;
    if (dx >= R || dx <= -R || dy >= R || dy <= -R) return;
    let d = Math.sqrt(dx * dx + dy * dy);
    if (d >= R) return;
    if (d < 0.001) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = Math.hypot(dx, dy); }
    const push = (R - d) * 0.5, nx = dx / d, ny = dy / d;
    const mu = u.stats.mass || 1, mo = o.stats.mass || 1, s = mu + mo;
    const w = this.game.world, ku = push * (mo / s) * 2, ko = push * (mu / s) * 2;
    // on ne pousse personne dans l'eau ou dans un arbre
    if (w.walkable(u.x - nx * ku, u.y - ny * ku)) { u.x -= nx * ku; u.y -= ny * ku; }
    if (w.walkable(o.x + nx * ko, o.y + ny * ko)) { o.x += nx * ko; o.y += ny * ko; }
  }
}
