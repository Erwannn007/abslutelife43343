import { rand } from '../core/rng.js';

// Projectiles : bombes (en cloche, explosent à l'impact), haches (tournoient),
// éclairs maléfiques (filent droit). Position en tuiles, z en pixels.
const G = 260; // gravité (px/s²) pour les tirs en cloche

export class Projectiles {
  constructor(game) {
    this.game = game;
    this.list = [];
  }

  clear() { this.list.length = 0; }

  // Tire depuis le soldat `a` vers sa cible (ou un point), selon la description `spec`.
  launch(a, target, spec) {
    // tüfek : fumée et éclair au départ du coup
    if (spec.kind === 'shot') {
      const fx = this.game.effects, dx = target.x - a.x, dy = target.y - a.y, d = Math.hypot(dx, dy) || 1;
      fx.dust(a.sx + ((dx - dy) / d) * 10, a.sy - 14 + ((dx + dy) / d) * 5, 8);
      fx.sparks(a.sx, a.sy - 16, 5);
      this.game.shake(1.5);
    }
    for (let i = 0; i < (spec.count || 1); i++) {
      let tx = target.x, ty = target.y;
      if (spec.spread && i > 0) { tx += rand(-spec.spread, spec.spread); ty += rand(-spec.spread, spec.spread); }
      const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy) || 1;
      const w = this.game.world, T = d / spec.speed, z0 = 16 + w.groundZ(a.x, a.y), zt = w.groundZ(tx, ty);
      this.list.push({
        kind: spec.kind, owner: a, faction: a.faction, spec,
        x: a.x + (dx / d) * 0.3, y: a.y + (dy / d) * 0.3, z: z0,
        vx: (dx / d) * spec.speed, vy: (dy / d) * spec.speed,
        vz: spec.arc ? (zt - z0 + (G * T * T) / 2) / T : 0,
        life: spec.arc ? T + 0.5 : 6.5 / spec.speed + 0.3, t: 0, delay: i * 0.12,
      });
    }
  }

  update(dt) {
    const g = this.game, L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += dt;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.spec.arc) { p.vz -= G * dt; p.z += p.vz * dt; }
      const sx = (p.x - p.y) * 16, sy = (p.x + p.y) * 8;
      if (p.kind === 'bolt' && Math.random() < 0.7) g.effects.ember(sx, sy - p.z + 10, '#c87aff');
      if (p.kind === 'bomb' && Math.random() < 0.5) g.effects.ember(sx, sy - p.z + 12, '#ffd34a');
      if (p.kind === 'ball' && Math.random() < 0.35) g.effects.ember(sx, sy - p.z + 10, '#6a6480');
      let done = false;
      if (p.spec.arc) {
        if (p.vz < 0 && p.z <= g.world.groundZ(p.x, p.y)) { if (p.spec.onLand) p.spec.onLand(p); else this.explode(p); done = true; }
      } else {
        // tir droit : touche le premier ennemi frôlé
        for (const o of g.grid.query(p.x, p.y, 0.6)) {
          if (o.alive && g.diplomacy.hostile(p.owner, o) && Math.hypot(o.x - p.x, o.y - p.y) < 0.55) {
            g.combat.strike(p.owner, o, { mult: p.spec.mult, knock: p.kind === 'axe' || p.kind === 'pilum' ? 6 : 3 });
            if (p.kind === 'bolt') g.effects.ring(sx, sy, 10, '#c87aff', 0.3);
            done = true;
            break;
          }
        }
      }
      if (done || p.life <= 0 || !g.world.contains(p.x, p.y)) { L[i] = L[L.length - 1]; L.pop(); }
    }
  }

  explode(p) {
    const g = this.game, fx = g.effects, sx = (p.x - p.y) * 16, sy = (p.x + p.y) * 8 - g.world.groundZ(p.x, p.y);
    fx.ring(sx, sy, p.spec.aoe * 20, '#ffb347', 0.4);
    fx.ring(sx, sy, p.spec.aoe * 12, '#fff3b0', 0.25);
    fx.sparks(sx, sy - 4, 14);
    fx.dust(sx, sy, 10);
    g.shake(3);
    for (const o of g.grid.query(p.x, p.y, p.spec.aoe)) {
      if (o.alive && g.diplomacy.hostile(p.owner, o) && Math.hypot(o.x - p.x, o.y - p.y) <= p.spec.aoe) {
        g.combat.strike(p.owner, o, { mult: p.spec.mult, aoe: p.spec.aoe, knock: 6, from: p });
      }
    }
  }

  draw(b, t) {
    for (const p of this.list) {
      if (p.delay > 0) continue;
      const x = Math.round((p.x - p.y) * 16), y = Math.round((p.x + p.y) * 8 - p.z) - 10;
      if (p.kind === 'ball') {
        // boulet de canon : sphère de fer, reflet en haut à gauche
        b.fillStyle = '#0c0e12'; b.fillRect(x - 2, y - 2, 4, 4);
        b.fillStyle = '#262a34'; b.fillRect(x - 1, y - 1, 2, 2);
        b.fillStyle = '#5e6678'; b.fillRect(x - 1, y - 1, 1, 1);
      } else if (p.kind === 'bomb') {
        b.fillStyle = '#14101c'; b.fillRect(x - 2, y - 2, 5, 5);
        b.fillStyle = '#3a3448'; b.fillRect(x - 1, y - 1, 3, 3);
        b.fillStyle = '#8a8498'; b.fillRect(x - 1, y - 1, 1, 1);
        b.fillStyle = Math.floor(t * 20) % 2 ? '#ffe07a' : '#ff6a3a'; b.fillRect(x + 1, y - 3, 1, 1);
      } else if (p.kind === 'spear') {
        // épieu du chasseur : hampe dans le sens du vol, pointe de fer
        let dx = (p.vx - p.vy) * 16, dy = (p.vx + p.vy) * 8 - p.vz;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l; dy /= l;
        b.fillStyle = '#2a1a0e';
        for (let i = -4; i <= 3; i++) b.fillRect(Math.round(x + dx * i) - 1, Math.round(y + dy * i) - 1, 2, 2);
        b.fillStyle = '#a87a52';
        for (let i = -4; i <= 2; i++) b.fillRect(Math.round(x + dx * i), Math.round(y + dy * i), 1, 1);
        b.fillStyle = '#dfe5ee';
        b.fillRect(Math.round(x + dx * 3), Math.round(y + dy * 3), 1, 1);
        b.fillRect(Math.round(x + dx * 4), Math.round(y + dy * 4), 1, 1);
      } else if (p.kind === 'pilum') {
        // pilum : longue hampe, long fer fin
        let dx = (p.vx - p.vy) * 16, dy = (p.vx + p.vy) * 8;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l; dy /= l;
        b.fillStyle = '#2a1a0e';
        for (let i = -6; i <= 5; i++) b.fillRect(Math.round(x + dx * i) - 1, Math.round(y + dy * i) - 1, 2, 2);
        b.fillStyle = '#a87a52';
        for (let i = -6; i <= 1; i++) b.fillRect(Math.round(x + dx * i), Math.round(y + dy * i), 1, 1);
        b.fillStyle = '#9aa3b4';
        for (let i = 2; i <= 5; i++) b.fillRect(Math.round(x + dx * i), Math.round(y + dy * i), 1, 1);
        b.fillStyle = '#dfe5ee'; b.fillRect(Math.round(x + dx * 6), Math.round(y + dy * 6), 1, 1);
      } else if (p.kind === 'shot') {
        // balle de mousquet : trait de lumière très court
        let dx = (p.vx - p.vy) * 16, dy = (p.vx + p.vy) * 8;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l; dy /= l;
        b.fillStyle = '#ffe07a';
        for (let i = -3; i <= 0; i++) b.fillRect(Math.round(x + dx * i), Math.round(y + dy * i), 1, 1);
        b.fillStyle = '#fff8e0'; b.fillRect(x, y, 2, 2);
      } else if (p.kind === 'axe') {
        // hache qui tournoie : manche + fer, 4 orientations
        const k = Math.floor(p.t * 16) % 4, dx = [1, 1, 0, -1][k], dy = [0, 1, 1, 1][k];
        b.fillStyle = '#1e120a';
        for (let i = -3; i <= 3; i++) b.fillRect(x + dx * i - 1, y + dy * i - 1, 3, 3);
        b.fillStyle = '#86593a';
        for (let i = -3; i <= 3; i++) b.fillRect(x + dx * i, y + dy * i, 1, 1);
        b.fillStyle = '#dfe5ee'; b.fillRect(x + dx * 3 - 1, y + dy * 3 - 1, 3, 3);
      } else {
        // éclair maléfique : orbe pourpre qui pulse
        const r = 2 + (Math.floor(t * 12) % 2);
        b.fillStyle = '#2a0a3a'; b.fillRect(x - r - 1, y - r - 1, r * 2 + 3, r * 2 + 3);
        b.fillStyle = '#9a3ac8'; b.fillRect(x - r, y - r, r * 2 + 1, r * 2 + 1);
        b.fillStyle = '#e0a0ff'; b.fillRect(x - 1, y - 1, 2, 2);
      }
      // ombre au sol
      const gz = this.game.world.groundZ(p.x, p.y);
      if (p.z > gz + 2) { b.fillStyle = 'rgba(10,30,12,0.35)'; b.fillRect(x - 2, Math.round((p.x + p.y) * 8 - gz) - 1, 5, 2); }
    }
  }
}
