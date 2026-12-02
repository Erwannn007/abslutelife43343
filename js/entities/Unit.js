import { animMeta, frameAt } from '../render/sprites/SpriteCache.js';
import { dir8 } from '../render/iso.js';
import { CONFIG } from '../config.js';

let NEXT_ID = 1;

// Une unité sur la carte (position en tuiles, z = hauteur en pixels).
// Le "cerveau" est dans AISystem, les coups dans CombatSystem.
export class Unit {
  constructor(type, x, y) {
    this.id = NEXT_ID++;
    this.type = type;
    this.faction = type.faction;
    this.x = x;
    this.y = y;
    this.z = CONFIG.UNITS.spawnHeight; // tombe du ciel à l'apparition
    this.vz = 0;
    this.vx = 0;
    this.vy = 0;
    this.kx = 0; // recul
    this.ky = 0;
    this.dir = 2; // 0..7, 2 = face caméra
    this.maxHp = type.stats.hp;
    this.hp = this.maxHp;
    this.alive = true;
    this.state = 'idle';
    this.anim = 'idle';
    this.animTime = Math.random() * 2;
    this.frame = 0;
    this.target = null;
    this.retarget = 0;
    this.cooldown = 0.3 + Math.random() * 0.5;
    this.hitDone = false;
    this.flash = 0;
    this.deadTime = 0;
    this.remove = false;
    this.wanderT = Math.random() * 2;
    this.wx = null;
    this.wy = null;
    this.kills = 0;
  }

  get stats() { return this.type.stats; }
  get sx() { return (this.x - this.y) * 16; }
  get sy() { return (this.x + this.y) * 8; }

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

  startAttack() {
    this.state = 'attack';
    this.setAnim('attack', true);
    this.hitDone = false;
    this.cooldown = this.stats.cooldown * (0.9 + Math.random() * 0.2);
    this.vx = this.vy = 0;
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
    if (this.state === 'attack' && !this.hitDone && meta.hit != null && f.index >= meta.hit) {
      this.hitDone = true;
      game.combat.resolveHit(this);
    }
    if (f.done && (this.state === 'attack' || this.state === 'hurt')) {
      this.state = 'idle';
      this.setAnim('idle');
    }
  }
}
