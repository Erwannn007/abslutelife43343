import { areHostile } from '../entities/factions.js';
import { rand, pick } from '../core/rng.js';
import { MOVES } from './moves.js';

// Cerveau des soldats : trouver un ennemi, marcher vers lui, choisir un coup selon
// son niveau (coups débloqués, recharges, ennemis autour). Sinon flâner.
export class AISystem {
  constructor(game) { this.game = game; }

  isEnemy(u, o) { return o.alive && o !== u && o.z <= 0 && areHostile(u.faction, o.faction); }

  findEnemy(u) {
    let best = null, bestD = Infinity;
    for (const o of this.game.units) {
      if (!this.isEnemy(u, o)) continue;
      const dx = o.x - u.x, dy = o.y - u.y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }

  enemiesNear(u, r) {
    let n = 0;
    for (const o of this.game.grid.query(u.x, u.y, r)) {
      if (this.isEnemy(u, o) && Math.hypot(o.x - u.x, o.y - u.y) <= r) n++;
    }
    return n;
  }

  // Coup à lancer maintenant (ou null si rien d'adapté à cette distance).
  chooseMove(u, dist) {
    const moves = u.moves;
    const special = moves.find((m) => MOVES[m].reach || MOVES[m].hits.some((h) => h.shock));
    if (special && u.moveReady(special)) {
      const m = MOVES[special];
      if (m.reach && dist <= m.reach && dist > u.stats.range * 0.6) return special;
      if (!m.reach && dist <= u.stats.range && this.enemiesNear(u, m.hits[0].aoe) >= 1) return special;
    }
    if (dist > u.stats.range) return null;
    if (moves.includes('spin') && u.moveReady('spin') && this.enemiesNear(u, MOVES.spin.hits[0].aoe) >= MOVES.spin.needNear) return 'spin';
    const basic = moves.filter((m) => !MOVES[m].cd);
    if (basic.includes('combo') && Math.random() < 0.4) return 'combo';
    return pick(basic);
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
      if (!t) { this.wander(u, dt); continue; }
      const dx = t.x - u.x, dy = t.y - u.y, d = Math.hypot(dx, dy) || 1;
      u.face(dx, dy);
      const move = u.cooldown <= 0 ? this.chooseMove(u, d) : null;
      if (move) { u.startMove(move); continue; }
      if (d > u.stats.range) {
        u.vx = (dx / d) * u.stats.speed;
        u.vy = (dy / d) * u.stats.speed;
        u.setState('walk');
      } else {
        u.vx = u.vy = 0;
        u.setState('idle');
      }
    }
  }

  wander(u, dt) {
    u.wanderT -= dt;
    if (u.wanderT <= 0) {
      if (Math.random() < 0.4) { u.wx = null; u.wanderT = rand(1, 3); }
      else { u.wx = u.x + rand(-3, 3); u.wy = u.y + rand(-3, 3); u.wanderT = rand(2, 4); }
    }
    if (u.wx != null) {
      const dx = u.wx - u.x, dy = u.wy - u.y, d = Math.hypot(dx, dy);
      if (d < 0.1) { u.wx = null; u.vx = u.vy = 0; u.setState('idle'); return; }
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
