import { animMeta, frameAt } from '../render/sprites/SpriteCache.js';
import { dir8 } from '../render/iso.js';
import { CONFIG } from '../config.js';
import { statsAt, LEVEL_XP, MAX_LEVEL } from './unitTypes.js';
import { rollPersonality, applyPersonality, TEMPERAMENTS, SIZES, TRAITS } from './personality.js';
import { MOVES } from '../systems/moves.js';
import { pick } from '../core/rng.js';

let NEXT_ID = 1;

// Un soldat : un individu avec son nom, sa personnalité (tempérament, taille, traits),
// son niveau, son expérience et ses victimes.
// Position en tuiles, z = hauteur en pixels. Le "cerveau" est dans AISystem,
// les coups dans CombatSystem.
export class Unit {
  constructor(type, x, y, level = 1) {
    this.id = NEXT_ID++;
    this.type = type;
    this.faction = type.faction;
    this.persona = rollPersonality();
    this.name = pick(this.persona.sex === 'female' && type.namesF ? type.namesF : type.names);
    // ---- Nemesis : histoire de l'individu
    this.renown = 0;
    this.epithet = null;
    this.epithetRank = null;
    this.memory = [];      // souvenirs marquants (les plus récents d'abord)
    this.scars = [];       // cicatrices visibles
    this.nemesis = null;   // ennemi juré à abattre (vengeance)
    this.deeds = { killsByType: {}, giantKills: 0, legendKills: 0, executions: 0, spares: 0, flees: 0, returns: 0, vengeances: 0 };
    this.ko = false;       // à terre, vaincu mais vivant
    this.koBy = null;
    this.sparedBy = null;
    this.pendingKO = null; // vaincu dont il doit décider le sort
    this.escaping = false; // se relève et fuit vers le bord du monde
    this.morale = 1;       // bonus de dégâts près d'une légende alliée
    this.refreshVariant();
    this.gz = 0;           // hauteur du sol sous ses pieds (px)
    this.age = 17 + Math.floor(Math.random() * 14);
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
    this.kills = 0;
    this.setLevel(level);
    this.xp = LEVEL_XP[this.level - 1];
    this.hp = this.maxHp;
    this.alive = true;
    this.state = 'idle';
    this.anim = 'idle';
    this.animTime = Math.random() * 2;
    this.animSpeed = 1;
    this.frame = 0;
    this.target = null;
    this.lastAttacker = null;
    this.retarget = 0;
    this.cooldown = 0.3 + Math.random() * 0.5;
    this.move = null;
    this.hitIdx = 0;
    this.moveCd = {};
    this.dashDir = null;
    this.buff = null;      // { damage, speed, left }
    this.raging = false;
    this.fleeing = false;
    this.backoff = 0;      // temps de recul restant (prudent)
    this.sinceHit = 99;    // secondes depuis le dernier coup reçu
    this.feared = 0;       // terreur restante (fuit fearFrom)
    this.fearFrom = null;
    this.bleed = null;     // { dps, left, by }
    this.cheer = 0;        // envie de célébrer après une victime
    this.flash = 0;
    this.deadTime = 0;
    this.remove = false;
    this.wanderT = Math.random() * 2;
    this.wx = null;
    this.wy = null;
  }

  get displayName() { return this.epithet ? `${this.name} ${this.epithet}` : this.name; }

  // Apparence propre à l'individu (sexe, cicatrices) : clé de cache des sprites.
  refreshVariant() {
    const fem = this.persona.sex === 'female';
    this.variant = { fem, scars: this.scars.slice(), key: `${fem ? 'f' : 'm'}${this.scars.join('.')}` };
  }

  addScar(s) {
    if (!this.scars.includes(s)) this.scars.push(s);
    this.refreshVariant();
    this.gz = 0;           // hauteur du sol sous ses pieds (px)
    this.age = 17 + Math.floor(Math.random() * 14);
  }

  get sx() { return (this.x - this.y) * 16; }
  // y écran au niveau du sol (le relief soulève le personnage)
  get sy() { return (this.x + this.y) * 8 - this.gz; }
  get title() { return this.type.levels[this.level - 1].title; }
  get moves() { return this.type.levels[this.level - 1].moves; }
  get nextXp() { return this.level < MAX_LEVEL ? LEVEL_XP[this.level] : null; }
  get temper() { return TEMPERAMENTS[this.persona.temper]; }
  get size() { return SIZES[this.persona.size]; }
  get traitLabels() { return this.persona.traits.map((t) => TRAITS[t].label); }

  // Multiplicateurs du moment (fureur, rage).
  get damageMul() { return (this.buff ? this.buff.damage : 1) * (this.raging ? 1.35 : 1) * this.morale; }
  get speedMul() { return (this.buff ? this.buff.speed : 1) * (this.raging ? 1.15 : 1); }

  setLevel(level) {
    const ratio = this.maxHp ? this.hp / this.maxHp : 1;
    this.level = Math.max(1, Math.min(MAX_LEVEL, level));
    this.stats = applyPersonality(statsAt(this.type, this.level), this.persona);
    this.maxHp = this.stats.hp;
    this.hp = Math.min(this.maxHp, Math.round(this.maxHp * Math.min(1, ratio + 0.35)));
  }

  setAnim(name, restart = false) {
    if (this.anim === name && !restart) return;
    this.anim = name;
    this.animTime = 0;
    this.animSpeed = 1;
    this.frame = 0;
  }

  setState(s) {
    if (this.state === s) return;
    this.state = s;
    if (s === 'walk' || s === 'idle') this.setAnim(s);
  }

  face(dx, dy) { if (dx || dy) this.dir = dir8(dx, dy); }

  moveReady(name) { return !(this.moveCd[name] > 0); }

  startMove(name, game) {
    const m = MOVES[name];
    // pas de l'ombre : disparaît dans un nuage et réapparaît dans le dos de la cible
    if (m.blink && this.target && game) {
      const t = this.target, dx = t.x - this.x, dy = t.y - this.y, d = Math.hypot(dx, dy) || 1;
      game.effects.smoke(this.sx, this.sy);
      this.x = t.x + (dx / d) * 0.6;
      this.y = t.y + (dy / d) * 0.6;
      game.world.clampEntity(this);
      game.effects.smoke(this.sx, this.sy);
      this.face(t.x - this.x, t.y - this.y);
    }
    this.move = m;
    this.state = 'attack';
    this.setAnim(m.anim, true);
    this.animSpeed = m.speed || 1;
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

  startCheer() {
    this.state = 'cheer';
    this.setAnim('cheer', true);
    this.vx = this.vy = 0;
    this.cheer = 0;
  }

  die() {
    this.alive = false;
    this.state = 'dead';
    this.setAnim('die', true);
    this.vx = this.vy = 0;
    this.target = null;
    this.buff = null;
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

    if (this.alive) {
      this.sinceHit += dt;
      // récupération hors combat (permet aux fuyards de revenir)
      if (this.sinceHit > 4 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.02 * dt);
      if (this.buff) {
        this.buff.left -= dt;
        if (Math.random() < dt * 14) game.effects.ember(this.sx, this.sy - 10, this.buff.color);
        if (this.buff.left <= 0) this.buff = null;
      }
      if (this.feared > 0) this.feared -= dt;
      if (this.cheer > 0) this.cheer -= dt;
      // saignement
      if (this.bleed) {
        this.bleed.left -= dt;
        this.hp -= this.bleed.dps * dt;
        this.sinceHit = 0;
        if (Math.random() < dt * 6) game.effects.blood(this.sx, this.sy, 0, 0.3, 1);
        if (this.hp <= 0) { game.combat.kill(this, this.bleed.by, { noKO: true }); return; }
        if (this.bleed.left <= 0) this.bleed = null;
      }
      // rage (tempérament enragé)
      const rageAt = this.temper.rageAt;
      if (rageAt) {
        const r = this.hp / this.maxHp < rageAt;
        if (r && !this.raging) game.effects.text(this.sx, this.sy - 44, 'RAGE !', '#ff4a3a', true);
        this.raging = r;
        if (r && Math.random() < dt * 8) game.effects.ember(this.sx, this.sy - 10, '#ff4a3a');
      }
    }

    // ruée (iaijutsu, charge) : le soldat fonce vers sa cible pendant l'animation
    if (this.state === 'attack' && this.dashDir) {
      const m = this.move.dash;
      if (this.frame >= m.from && this.frame < m.to && this.dashDir.left > 0) {
        const step = Math.min(this.dashDir.left, m.speed * dt);
        const nx = this.x + this.dashDir.x * step, ny = this.y + this.dashDir.y * step;
        if (game.world.walkable(nx, ny)) { this.x = nx; this.y = ny; this.dashDir.left -= step; }
        else this.dashDir.left = 0; // un obstacle arrête la ruée
        if (Math.random() < 0.6) game.effects.ghost(game.sprites.get(this.type, this.level, this.anim, this.dir, this.frame, false, this.persona.size, this.variant), this.sx, this.sy - this.z);
      }
    }

    // contourne l'eau, les arbres et les rochers ; ne traverse jamais un obstacle
    const w = game.world;
    if (this.vx || this.vy) {
      const st = w.steer(this.x, this.y, this.vx, this.vy);
      if (st) { this.vx = st[0]; this.vy = st[1]; }
    }
    const nx = this.x + (this.vx + this.kx) * dt, ny = this.y + (this.vy + this.ky) * dt;
    if (w.walkable(nx, ny)) { this.x = nx; this.y = ny; }
    else if (w.walkable(nx, this.y)) this.x = nx;
    else if (w.walkable(this.x, ny)) this.y = ny;
    else { this.kx = this.ky = 0; }
    // le personnage suit le relief en douceur
    const gz = w.groundZ(this.x, this.y);
    this.gz += (gz - this.gz) * Math.min(1, dt * 14);
    const damp = Math.exp(-9 * dt);
    this.kx *= damp;
    this.ky *= damp;
    game.world.clampEntity(this);

    if (!this.alive && !this.ko) this.deadTime += dt;
    if (this.backoff > 0) this.backoff -= dt;

    const meta = animMeta(this.type, this.anim);
    this.animTime += dt * this.animSpeed;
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
    if (f.done && (this.state === 'attack' || this.state === 'hurt' || this.state === 'cheer')) {
      if (this.state === 'attack' && this.temper.backoff) this.backoff = 0.7;
      this.state = 'idle';
      this.move = null;
      this.setAnim('idle');
    }
  }
}
