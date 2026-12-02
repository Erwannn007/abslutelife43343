import { areHostile } from '../entities/factions.js';
import { rand, pick } from '../core/rng.js';
import { MOVES } from './moves.js';

// Cerveau des soldats. Chacun se bat selon son tempérament :
//  - lâche : fuit quand il est blessé ou débordé, revient une fois remis
//  - prudent : recule après chaque coup et attend sa recharge
//  - sanguinaire : s'acharne sur les plus faibles ; enragé : poursuit celui qui l'a frappé
//  - courageux : ne fuit jamais ; calme : ne fuit qu'au tout dernier moment
// Puis il choisit un coup selon son niveau (coups débloqués, recharges, ennemis autour).
export class AISystem {
  constructor(game) { this.game = game; }

  isEnemy(u, o) { return o.alive && o !== u && o.z <= 0 && areHostile(u.faction, o.faction); }

  findEnemy(u) {
    const T = u.temper;
    if (T.vengeful && u.lastAttacker && u.lastAttacker.alive) return u.lastAttacker;
    let best = null, bestScore = Infinity;
    for (const o of this.game.units) {
      if (!this.isEnemy(u, o)) continue;
      const d = Math.hypot(o.x - u.x, o.y - u.y);
      // sanguinaire : préfère une proie blessée proche à un ennemi en pleine forme
      const score = T.targetWeak && d < 7 ? d * 0.4 + (o.hp / o.maxHp) * 6 : d;
      if (score < bestScore) { bestScore = score; best = o; }
    }
    return best;
  }

  count(u, r, enemies) {
    let n = 0;
    for (const o of this.game.grid.query(u.x, u.y, r)) {
      if (o === u || !o.alive || Math.hypot(o.x - u.x, o.y - u.y) > r) continue;
      if (enemies ? this.isEnemy(u, o) : !areHostile(u.faction, o.faction)) n++;
    }
    return n;
  }

  enemiesNear(u, r) { return this.count(u, r, true); }

  alliesHurt(u, r) {
    for (const o of this.game.grid.query(u.x, u.y, r)) {
      if (o !== u && o.alive && !areHostile(u.faction, o.faction) && o.hp / o.maxHp < 0.6) return true;
    }
    return false;
  }

  // Coup à lancer maintenant (ou null si rien d'adapté à cette distance).
  chooseMove(u, dist) {
    const moves = u.moves, range = u.stats.range;
    // coups spéciaux (avec recharge), du plus puissant au plus simple
    for (let i = moves.length - 1; i >= 0; i--) {
      const name = moves[i], m = MOVES[name];
      if (!m.cd || !u.moveReady(name)) continue;
      if (m.self) {
        const heal = m.hits[0].heal;
        if (heal && (u.hp / u.maxHp < 0.6 || this.alliesHurt(u, heal.r))) return name;
        if (m.hits[0].buff && dist < 3) return name;
        continue;
      }
      if (m.reach) { if (dist <= m.reach && dist > range * 0.6) return name; continue; }
      if (dist > range) continue;
      const aoe = m.hits[0].aoe;
      if (!aoe || this.enemiesNear(u, aoe) >= (m.needNear || 1)) return name;
    }
    if (dist > range) return null;
    const basic = moves.filter((m) => !MOVES[m].cd);
    if (basic.includes('combo') && Math.random() < 0.4) return 'combo';
    return pick(basic);
  }

  shout(u, text, color) {
    if (u.shoutT > 0) return;
    u.shoutT = 4;
    this.game.effects.text(u.sx, u.sy - 40, text, color);
  }

  update(dt) {
    for (const u of this.game.units) {
      if (!u.alive || u.z > 0) continue;
      u.cooldown -= dt;
      u.retarget -= dt;
      if (u.state === 'attack' || u.state === 'hurt') { u.vx = u.vy = 0; continue; }
      const T = u.temper, speed = u.stats.speed * u.speedMul, hpr = u.hp / u.maxHp;

      // ---- fuite (au moins 3 s une fois décidée, pour ne pas hésiter sans arrêt)
      const outnumbered = () => T.outnumbered && this.enemiesNear(u, 2.5) >= this.count(u, 2.5, false) + 3;
      u.fleeT = (u.fleeT || 0) - dt;
      u.shoutT = (u.shoutT || 0) - dt;
      if (u.fleeing) {
        const safe = this.enemiesNear(u, 6) === 0;
        if (u.fleeT <= 0 && (safe || (hpr > (T.flee || 0) + 0.25 && !outnumbered()))) {
          u.fleeing = false;
          if (!safe) this.shout(u, 'Je reviens !', '#bfe3ff');
        }
      } else if ((T.flee && hpr < T.flee) || outnumbered()) {
        u.fleeing = true;
        u.fleeT = 3;
        u.target = null;
        this.shout(u, 'Fuyez !', '#cfd6e4');
      }
      if (u.fleeing) {
        const e = this.findEnemy(u);
        if (e) {
          const dx = u.x - e.x, dy = u.y - e.y, d = Math.hypot(dx, dy) || 1;
          u.vx = (dx / d) * speed * 1.1;
          u.vy = (dy / d) * speed * 1.1;
          u.face(dx, dy);
          u.setState('walk');
          continue;
        }
      }

      // ---- cible
      if (!u.target || !u.target.alive || u.retarget <= 0) {
        u.target = this.findEnemy(u);
        u.retarget = rand(0.4, 0.8);
      }
      const t = u.target;
      if (!t) { this.wander(u, dt); continue; }
      const dx = t.x - u.x, dy = t.y - u.y, d = Math.hypot(dx, dy) || 1;
      u.face(dx, dy);

      // ---- prudent : recule après un coup, attend sa recharge hors de portée
      if (u.backoff > 0 || (T.backoff && u.cooldown > 0.35 && d < u.stats.range * 1.6)) {
        if (d < u.stats.range * 1.8) {
          u.vx = (-dx / d) * speed * 0.6;
          u.vy = (-dy / d) * speed * 0.6;
          u.setState('walk');
        } else { u.vx = u.vy = 0; u.setState('idle'); }
        continue;
      }

      const move = u.cooldown <= 0 ? this.chooseMove(u, d) : null;
      if (move) { u.startMove(move); continue; }
      if (d > u.stats.range) {
        u.vx = (dx / d) * speed;
        u.vy = (dy / d) * speed;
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
