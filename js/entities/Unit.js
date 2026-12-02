import { animMeta, frameAt } from '../render/sprites/SpriteCache.js';
import { dir8 } from '../render/iso.js';
import { CONFIG } from '../config.js';
import { statsAt, LEVEL_XP, MAX_LEVEL } from './unitTypes.js';
import { MOVES } from '../systems/moves.js';
import { pick } from '../core/rng.js';

let NEXT_ID = 1;

// Un soldat : un individu avec son nom, son niveau, son expérience et ses victimes.
// Position en tuiles, z = hauteur en pixels. Le "cerveau" est dans AISystem,
// les coups dans CombatSystem.
export class Unit {
  constructor(type, x, y, level = 1) {
    this.id = NEXT_ID++;
    this.type = type;
    this.faction = type.faction;
    this.name = pick(type.names);
    this.x = x;
    this.y = y;
    this.z = CONFIG.UNITS.spawnHeight; // tombe du ciel à l'apparition
    this.vz = 0;
    this.vx = 0;
    this.vy = 0;
    this.kx = 0; // recul
    this.ky = 0;
    this.dir = 2; // 0..7, 2 = face caméra
    this.level = 1;
    this.xp = 0;
    this.kills = 0;
    this.setLevel(level);
    this.xp = LEVEL_XP[this.level - 1];
    this.hp = this.maxHp;
    this.alive = true;
    this.state = 'idle';
    this.anim = 'idle';
    this.animTime = Math.random() * 2;
    this.frame = 0;
    this.target = null;
    this.retarget = 0;
    this.cooldown = 0.3 + Math.random() * 0.5;
    this.move = null;
    this.hitIdx = 0;
    this.moveCd = {};
    this.dashDir = null;
    this.flash = 0;
    this.deadTime = 0;
    this.remove = false;
    this.wanderT = Math.random() * 2;
    this.wx = null;
    this.wy = null;
  }

  get sx() { return (this.x - this.y) * 16; }
  get sy() { return (this.x + this.y) * 8; }
  get title() { return this.type.levels[this.level - 1].title; }
  get moves() { return this.type.levels[this.level - 1].moves; }
  get nextXp() { return this.level < MAX_LEVEL ? LEVEL_XP[this.level] : null; }

  setLevel(level) {
    const ratio = this.maxHp ? this.hp / this.maxHp : 1;
    this.level = Math.max(1, Math.min(MAX_LEVEL, level));
    this.stats = statsAt(this.type, this.level);
    this.maxHp = this.stats.hp;
    this.hp = Math.min(this.maxHp, Math.round(this.maxHp * Math.min(1, ratio + 0.35)));
  }

  setAnim(name, restart = false) {
    if (this.anim === name && !restart) return;
    this.anim = name;
    this.animTime = 0;
    this.frame = 0;
  }

  setState(s) {
    if (this.state === s) return;
    this.state = s;
    if (s === 'walk' || s === 'idle') this.setAnim(s);
  }

  face(dx, dy) { if (dx || dy) this.dir = dir8(dx, dy); }

  moveReady(name) { return !(this.moveCd[name] > 0); }

  startMove(name) {
    const m = MOVES[name];
    this.move = m;
    this.state = 'attack';
    this.setAnim(m.anim, true);
    this.hitIdx = 0;
    this.cooldown = this.stats.cooldown * (m.cdMult || 1) * (0.9 + Math.random() * 0.2);
    if (m.cd) this.moveCd[name] = m.cd;
    this.vx = this.vy = 0;
    this.dashDir = null;
    if (m.dash && this.target) {
      const dx = this.target.x - this.x, dy = this.target.y - this.y, d = Math.hypot(dx, dy) || 1;
      this.dashDir = { x: dx / d, y: dy / d, left: Math.max(0, d - 0.6) };
    }
  }

  hurt() {
    if (this.state === 'idle' || this.state === 'walk') {
      this.state = 'hurt';
      this.setAnim('hurt', true);
      this.vx = this.vy = 0;
    }
  }

  die() {
    this.alive = false;
    this.state = 'dead';
    this.setAnim('die', true);
    this.vx = this.vy = 0;
    this.target = null;
  }

  update(dt, game) {
    if (this.z > 0 || this.vz !== 0) {
      this.vz -= 600 * dt;
      this.z += this.vz * dt;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
        game.effects.dust(this.sx, this.sy, 8);
      }
    }
    if (this.flash > 0) this.flash -= dt;
    for (const k in this.moveCd) this.moveCd[k] -= dt;

    // ruée (iaijutsu) : le soldat fonce vers sa cible pendant l'animation
    if (this.state === 'attack' && this.dashDir) {
      const m = this.move.dash;
      if (this.frame >= m.from && this.frame < m.to && this.dashDir.left > 0) {
        const step = Math.min(this.dashDir.left, m.speed * dt);
        this.x += this.dashDir.x * step;
        this.y += this.dashDir.y * step;
        this.dashDir.left -= step;
        if (Math.random() < 0.6) game.effects.ghost(game.sprites.get(this.type, this.level, this.anim, this.dir, this.frame), this.sx, this.sy - this.z);
      }
    }

    this.x += (this.vx + this.kx) * dt;
    this.y += (this.vy + this.ky) * dt;
    const damp = Math.exp(-9 * dt);
    this.kx *= damp;
    this.ky *= damp;
    game.world.clampEntity(this);

    if (!this.alive) this.deadTime += dt;

    const meta = animMeta(this.type, this.anim);
    this.animTime += dt;
    const f = frameAt(meta, this.animTime);
    this.frame = f.index;
    if (this.state === 'attack' && this.move) {
      const hits = this.move.hits;
      while (this.hitIdx < hits.length && f.index >= hits[this.hitIdx].f) {
        game.combat.resolveHit(this, this.move, hits[this.hitIdx]);
        this.hitIdx++;
        if (!this.alive) return;
      }
    }
    if (f.done && (this.state === 'attack' || this.state === 'hurt')) {
      this.state = 'idle';
      this.move = null;
      this.setAnim('idle');
    }
  }
}
