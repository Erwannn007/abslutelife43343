import { dir8 } from '../render/iso.js';
import { rand } from '../core/rng.js';
import { areHostile } from '../entities/factions.js';

// Résolution d'un impact au moment exact où la lame frappe.
// Les dégâts rapportent de l'expérience ; tuer en rapporte beaucoup plus.
export class CombatSystem {
  constructor(game) { this.game = game; }

  resolveHit(a, move, hit) {
    const g = this.game, fx = g.effects;
    if (hit.heal) return this.heal(a, hit.heal);
    if (hit.buff) return this.fury(a, hit.buff);
    let targets;
    if (hit.aoe) {
      targets = g.grid.query(a.x, a.y, hit.aoe).filter((o) => o.alive && areHostile(a.faction, o.faction) && Math.hypot(o.x - a.x, o.y - a.y) <= hit.aoe);
      if (hit.shock) {
        fx.ring(a.sx, a.sy, hit.aoe * 22, '#fff6d8', 0.5);
        fx.ring(a.sx, a.sy, hit.aoe * 14, '#ffe08a', 0.35);
        fx.dust(a.sx, a.sy, 18);
        g.shake(6);
      } else {
        fx.ring(a.sx, a.sy, hit.aoe * 18, '#e6f4ff', 0.25);
      }
    } else {
      const t = a.target;
      const reach = a.stats.range + 0.35 + (move.reach ? 0.8 : 0);
      targets = t && t.alive && Math.hypot(t.x - a.x, t.y - a.y) <= reach ? [t] : [];
      if (move.dash) fx.ring(a.sx, a.sy - 12, 14, '#e6f4ff', 0.2);
    }
    for (const t of targets) this.strike(a, t, hit);
  }

  // Ralliement : soigne le lanceur et ses alliés proches.
  heal(a, h) {
    const g = this.game, fx = g.effects;
    fx.ring(a.sx, a.sy, h.r * 20, '#9dffa8', 0.6);
    fx.text(a.sx, a.sy - 46, 'Ralliement !', '#9dffa8', true);
    for (const o of g.grid.query(a.x, a.y, h.r)) {
      if (!o.alive || areHostile(a.faction, o.faction) || Math.hypot(o.x - a.x, o.y - a.y) > h.r) continue;
      const n = Math.round(o.maxHp * (o === a ? h.self : h.allies));
      o.hp = Math.min(o.maxHp, o.hp + n);
      fx.sparkle(o.sx, o.sy, ['#9dffa8', '#e6ffe8', '#5ad06a'], 10);
      fx.text(o.sx, o.sy - 34, `+${n}`, '#9dffa8');
    }
  }

  // Fureur : dégâts et vitesse en hausse quelques secondes.
  fury(a, b) {
    const fx = this.game.effects;
    a.buff = { damage: b.damage, speed: b.speed, left: b.dur, color: '#ff4a3a' };
    fx.ring(a.sx, a.sy, 30, '#ff4a3a', 0.6);
    fx.ring(a.sx, a.sy, 18, '#ffb0a0', 0.4);
    fx.text(a.sx, a.sy - 46, 'Fureur !', '#ff4a3a', true);
    this.game.shake(4);
  }

  strike(a, t, hit) {
    const g = this.game, fx = g.effects;
    const dx = t.x - a.x, dy = t.y - a.y, d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    // direction du coup à l'écran (pour le sang, les étincelles)
    const ex = (nx - ny) * 16, ey = (nx + ny) * 8, el = Math.hypot(ex, ey) || 1;
    const snx = ex / el, sny = ey / el;
    const ts = t.stats;
    if (!t.target || !t.target.alive) t.target = a; // riposte
    t.lastAttacker = a;
    t.sinceHit = 0;

    if (!hit.aoe && Math.random() < (ts.dodge || 0)) {
      t.kx += nx * 3.5;
      t.ky += ny * 3.5;
      fx.text(t.sx, t.sy - 36, 'esquive', '#bfe3ff');
      return;
    }
    // bloquer : seulement si la cible regarde l'attaquant (à 45° près)
    const diff = Math.abs(((dir8(-dx, -dy) - t.dir) % 8 + 12) % 8 - 4);
    if (!hit.shock && diff <= 1 && Math.random() < (ts.block || 0)) {
      fx.sparks(t.sx - snx * 5, t.sy - 14, 9);
      fx.text(t.sx, t.sy - 36, 'bloqué', '#ffe08a');
      t.kx += nx * 1.6;
      t.ky += ny * 1.6;
      return;
    }

    let dmg = rand(a.stats.damage[0], a.stats.damage[1]) * hit.mult * a.damageMul;
    // courageux : plus fort quand il est en infériorité numérique
    if (a.temper.braveBonus && g.ai.enemiesNear(a, 2.5) > g.ai.count(a, 2.5, false) + 1) dmg *= a.temper.braveBonus;
    const crit = Math.random() < (hit.crit ?? 0.1) + (a.stats.crit || 0);
    if (crit) dmg *= 1.6;
    dmg = Math.max(1, Math.round(dmg - (ts.armor || 0)));

    t.hp -= dmg;
    t.flash = 0.12;
    const push = (hit.knock || (crit ? 5.5 : 3)) / (ts.mass || 1);
    t.kx += nx * push;
    t.ky += ny * push;
    fx.blood(t.sx, t.sy, snx, sny, crit ? 14 : 7);
    fx.text(t.sx, t.sy - 36, String(dmg), crit ? '#ff6a3a' : '#ffffff', crit);
    g.giveXp(a, dmg * (a.stats.xp || 1));

    if (t.hp <= 0) {
      t.hp = 0;
      t.die();
      a.kills++;
      fx.blood(t.sx, t.sy, snx, sny, 16);
      g.giveXp(a, (30 + 12 * t.level) * (a.stats.xp || 1));
      g.bus.emit('death', { victim: t, killer: a });
    } else {
      t.hurt();
    }
  }
}
