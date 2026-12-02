import { dirFromVector } from '../core/dirs.js';
import { randInt } from '../core/rng.js';

// Résolution d'un coup au moment exact où la lame frappe (frame d'impact de l'animation).
export class CombatSystem {
  constructor(game) { this.game = game; }

  resolveHit(a) {
    const t = a.target, fx = this.game.effects;
    if (!t || !t.alive) return;
    const dx = t.x - a.x, dy = t.y - a.y, d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    if (d > a.stats.range + 6) return; // la cible s'est éloignée : coup dans le vide

    const ts = t.stats;
    if (!t.target || !t.target.alive) t.target = a; // riposte

    if (Math.random() < (ts.dodge || 0)) {
      t.kx += nx * 80;
      t.ky += ny * 80;
      fx.text(t.x, t.y - 24, 'esquive', '#bfe3ff');
      return;
    }
    const facing = dirFromVector(-dx, -dy) === t.dir;
    if (facing && Math.random() < (ts.block || 0)) {
      fx.sparks(t.x - nx * 5, t.y - 12, 9);
      fx.text(t.x, t.y - 24, 'bloqué', '#ffe08a');
      t.kx += nx * 35;
      t.ky += ny * 35;
      return;
    }

    let dmg = randInt(a.stats.damage[0], a.stats.damage[1]);
    const crit = Math.random() < 0.1;
    if (crit) dmg = Math.round(dmg * 1.6);
    dmg = Math.max(1, dmg - (ts.armor || 0));

    t.hp -= dmg;
    t.flash = 0.12;
    const push = (crit ? 120 : 65) / (ts.mass || 1);
    t.kx += nx * push;
    t.ky += ny * push;
    fx.blood(t.x, t.y, nx, ny, crit ? 14 : 7);
    fx.text(t.x, t.y - 24, String(dmg), crit ? '#ff6a3a' : '#ffffff', crit);

    if (t.hp <= 0) {
      t.hp = 0;
      t.die();
      a.kills++;
      fx.blood(t.x, t.y, nx, ny, 16);
      this.game.bus.emit('death', t);
    } else {
      t.hurt();
    }
  }
}
