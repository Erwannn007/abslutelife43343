import { CONFIG } from '../config.js';

// Les unités se repoussent pour ne pas se superposer.
export class PhysicsSystem {
  constructor(game) {
    this.game = game;
    this.tmp = [];
  }

  update() {
    const R = CONFIG.UNITS.separation, grid = this.game.grid;
    for (const u of this.game.units) {
      if (!u.alive || u.z > 0) continue;
      const near = grid.query(u.x, u.y, R, this.tmp);
      for (const o of near) {
        if (o.id <= u.id || o.z > 0 || !o.alive) continue;
        let dx = o.x - u.x, dy = o.y - u.y;
        if (dx >= R || dx <= -R || dy >= R || dy <= -R) continue;
        let d = Math.sqrt(dx * dx + dy * dy);
        if (d >= R) continue;
        if (d < 0.001) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = Math.hypot(dx, dy); }
        const push = (R - d) * 0.5, nx = dx / d, ny = dy / d;
        const mu = u.stats.mass || 1, mo = o.stats.mass || 1, s = mu + mo;
        const w = this.game.world, ku = push * (mo / s) * 2, ko = push * (mu / s) * 2;
        // on ne pousse personne dans l'eau ou dans un arbre
        if (w.walkable(u.x - nx * ku, u.y - ny * ku)) { u.x -= nx * ku; u.y -= ny * ku; }
        if (w.walkable(o.x + nx * ko, o.y + ny * ko)) { o.x += nx * ko; o.y += ny * ko; }
      }
    }
  }
}
