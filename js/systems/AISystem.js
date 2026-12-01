import { areHostile } from '../entities/factions.js';
import { rand } from '../core/rng.js';

// Cerveau des unités : trouver un ennemi, marcher vers lui, attaquer. Sinon flâner.
export class AISystem {
  constructor(game) { this.game = game; }

  findEnemy(u) {
    let best = null, bestD = Infinity;
    for (const o of this.game.units) {
      if (!o.alive || o === u || o.z > 0 || !areHostile(u.faction, o.faction)) continue;
      const dx = o.x - u.x, dy = o.y - u.y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }

  update(dt) {
    for (const u of this.game.units) {
      if (!u.alive || u.z > 0) continue;
      u.cooldown -= dt;
      u.retarget -= dt;
      if (u.state === 'attack' || u.state === 'hurt') { u.vx = u.vy = 0; continue; }

      if (!u.target || !u.target.alive || u.retarget <= 0) {
        u.target = this.findEnemy(u);
        u.retarget = rand(0.4, 0.8);
      }

      const t = u.target;
      if (t) {
        const dx = t.x - u.x, dy = t.y - u.y, d = Math.hypot(dx, dy) || 1;
        if (d > u.stats.range) {
          u.vx = (dx / d) * u.stats.speed;
          u.vy = (dy / d) * u.stats.speed;
          u.face(dx, dy);
          u.setState('walk');
        } else {
          u.vx = u.vy = 0;
          u.face(dx, dy);
          if (u.cooldown <= 0) u.startAttack();
          else u.setState('idle');
        }
      } else {
        this.wander(u, dt);
      }
    }
  }

  wander(u, dt) {
    u.wanderT -= dt;
    if (u.wanderT <= 0) {
      if (Math.random() < 0.4) { u.wx = null; u.wanderT = rand(1, 3); }
      else { u.wx = u.x + rand(-50, 50); u.wy = u.y + rand(-50, 50); u.wanderT = rand(2, 4); }
    }
    if (u.wx != null) {
      const dx = u.wx - u.x, dy = u.wy - u.y, d = Math.hypot(dx, dy);
      if (d < 2) { u.wx = null; u.vx = u.vy = 0; u.setState('idle'); return; }
      const sp = u.stats.speed * 0.4;
      u.vx = (dx / d) * sp;
      u.vy = (dy / d) * sp;
      u.face(dx, dy);
      u.setState('walk');
    } else {
      u.vx = u.vy = 0;
      u.setState('idle');
    }
  }
}
