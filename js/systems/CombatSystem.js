import { dir8 } from '../render/iso.js';
import { rand } from '../core/rng.js';
import { laws } from '../core/laws.js';

// Résolution d'un impact au moment exact où la lame frappe.
// Les dégâts rapportent de l'expérience ; tuer en rapporte beaucoup plus.
export class CombatSystem {
  constructor(game) { this.game = game; }

  resolveHit(a, move, hit) {
    const g = this.game, fx = g.effects;
    if (hit.wall) { g.kingdoms.hitWall(a); return; }
    // coup de grâce sur un vaincu à terre
    if (hit.execute) {
      const t = a.target;
      if (t && t.ko && Math.hypot(t.x - a.x, t.y - a.y) < 1.6) g.nemesis.execute(a, t);
      return;
    }
    // effets de soutien (peuvent se cumuler sur un même impact)
    if (hit.heal) this.heal(a, hit.heal, !hit.buff);
    if (hit.buff) this.fury(a, hit.buff);
    if (hit.fear) this.fear(a, hit.fear);
    if (hit.projectile) {
      const t = a.target;
      if (t && t.alive) g.projectiles.launch(a, t, hit.projectile);
    }
    if (!hit.mult) return;
    let targets;
    if (hit.aoe) {
      targets = g.grid.query(a.x, a.y, hit.aoe).filter((o) => o.alive && g.diplomacy.hostile(a, o) && Math.hypot(o.x - a.x, o.y - a.y) <= hit.aoe);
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
  heal(a, h, announce = true) {
    const g = this.game, fx = g.effects;
    fx.ring(a.sx, a.sy, h.r * 20, '#9dffa8', 0.6);
    if (announce) fx.text(a.sx, a.sy - 46, h.label || 'Ralliement !', '#9dffa8', true);
    for (const o of g.grid.query(a.x, a.y, h.r)) {
      if (!o.alive || g.diplomacy.hostile(a, o) || Math.hypot(o.x - a.x, o.y - a.y) > h.r) continue;
      const n = Math.round(o.maxHp * (o === a ? h.self : h.allies));
      if (!n) continue;
      o.hp = Math.min(o.maxHp, o.hp + n);
      fx.sparkle(o.sx, o.sy, ['#9dffa8', '#e6ffe8', '#5ad06a'], 10);
      fx.text(o.sx, o.sy - 34, `+${n}`, '#9dffa8');
    }
  }

  // Fureur / cri de guerre : dégâts et vitesse en hausse (avec r : aussi les alliés proches).
  fury(a, b) {
    const g = this.game, fx = g.effects;
    const color = b.r ? '#ffb347' : '#ff4a3a';
    const who = b.r ? g.grid.query(a.x, a.y, b.r).filter((o) => o.alive && !g.diplomacy.hostile(a, o) && Math.hypot(o.x - a.x, o.y - a.y) <= b.r) : [a];
    if (!who.includes(a)) who.push(a);
    for (const o of who) o.buff = { damage: b.damage, speed: b.speed, guard: b.guard || 0, left: b.dur, color: b.color || color };
    fx.ring(a.sx, a.sy, (b.r || 1.4) * 22, b.color || color, 0.6);
    fx.ring(a.sx, a.sy, 18, '#ffe0c0', 0.4);
    fx.text(a.sx, a.sy - 46, b.label || (b.r ? 'Cri de guerre !' : 'Fureur !'), b.color || color, true);
    g.shake(4);
  }

  // Rugissement : les ennemis proches sont terrifiés et fuient.
  fear(a, f) {
    const g = this.game, fx = g.effects;
    fx.ring(a.sx, a.sy, f.r * 22, '#c8a0ff', 0.6);
    fx.ring(a.sx, a.sy, f.r * 12, '#ffffff', 0.4);
    fx.text(a.sx, a.sy - 48, 'ROAAAR !', '#c8a0ff', true);
    g.shake(5);
    for (const o of g.grid.query(a.x, a.y, f.r)) {
      if (!o.alive || !g.diplomacy.hostile(a, o) || Math.hypot(o.x - a.x, o.y - a.y) > f.r) continue;
      if (o.temper.flee === 0 && Math.random() < 0.5) { fx.text(o.sx, o.sy - 34, 'inébranlable', '#ffe08a'); continue; } // les braves résistent parfois
      o.feared = f.dur;
      o.fearFrom = a;
      fx.text(o.sx, o.sy - 34, 'peur !', '#c8a0ff');
    }
  }

  // Défaite d'un soldat : parfois K.O. (vaincu mais vivant), sinon la mort.
  kill(t, a, opts = {}) {
    const g = this.game;
    t.hp = 0;
    if (!opts.noKO && a && g.nemesis.canKnockOut(t, a)) {
      g.nemesis.knockOut(t, a);
      g.giveXp(a, (20 + 8 * t.level) * (a.stats.xp || 1));
      return;
    }
    t.die();
    g.effects.blood(t.sx, t.sy, 0, 1, 16);
    if (a) {
      a.kills++;
      a.cheer = 1.2; // il célébrera s'il n'a plus d'ennemi au contact
      g.giveXp(a, (30 + 12 * t.level) * (a.stats.xp || 1));
      g.nemesis.onKill(a, t);
    }
    g.bus.emit('death', { victim: t, killer: a, executed: !!opts.executed });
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
    if (t.buff && t.buff.guard) dmg *= t.buff.guard; // tortue romaine : boucliers serrés
    // courageux : plus fort quand il est en infériorité numérique
    if (a.temper.braveBonus && g.ai.enemiesNear(a, 2.5) > g.ai.count(a, 2.5, false) + 1) dmg *= a.temper.braveBonus;
    const crit = Math.random() < (hit.crit ?? 0.1) + (a.stats.crit || 0);
    if (crit) dmg *= 1.6;
    // derrière ses remparts, on se bat mieux (abri, hauteur, on connaît chaque recoin)
    const H = t.home;
    if (H && !H.dead && H.walls && H.walls.hp.size >= 4 && g.kingdoms.inside(t, H) && !g.kingdoms.inside(a, H)) dmg *= 0.6;
    else if (H && !H.dead && H.walls && H.walls.hp.size >= 4 && g.kingdoms.inside(t, H)) dmg *= 0.8;
    dmg = Math.max(1, Math.round(dmg * laws.damage - (ts.armor || 0)));

    t.hp -= dmg;
    t.flash = 0.12;
    const push = (hit.knock || (crit ? 5.5 : 3)) / (ts.mass || 1);
    t.kx += nx * push;
    t.ky += ny * push;
    fx.blood(t.sx, t.sy, snx, sny, crit ? 14 : 7);
    fx.text(t.sx, t.sy - 36, String(dmg), crit ? '#ff6a3a' : '#ffffff', crit);
    g.giveXp(a, dmg * (a.stats.xp || 1));
    if (hit.bleed) {
      t.bleed = { dps: (a.stats.damage[0] + a.stats.damage[1]) * 0.15, left: hit.bleed.dur, by: a };
      fx.text(t.sx, t.sy - 44, 'saigne', '#ff5a5a');
    }

    if (t.hp <= 0) {
      fx.blood(t.sx, t.sy, snx, sny, 16);
      this.kill(t, a);
    } else {
      t.hurt();
    }
  }
}
