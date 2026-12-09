import { animMeta, frameAt, soldierGfx, civGfx } from '../render/sprites/SpriteCache.js';
import { JOBS, AGE_LABEL, ADULT_AT, ELDER_AT } from './jobs.js';
import { dir8 } from '../render/iso.js';
import { CONFIG } from '../config.js';
import { statsAt, LEVEL_XP, MAX_LEVEL } from './unitTypes.js';
import { rollPersonality, applyPersonality, TEMPERAMENTS, SIZES, TRAITS } from './personality.js';
import { MOVES } from '../systems/moves.js';
import { pick } from '../core/rng.js';
import { priestTitle } from '../systems/Faith.js';

let NEXT_ID = 1;
// après un chargement : les nouveaux individus reprennent la numérotation après les anciens
export function reserveUnitIds(max) { NEXT_ID = Math.max(NEXT_ID, max + 1); }

// Un individu : soldat ou villageois, avec son nom, sa personnalité (tempérament, taille,
// traits), son âge, sa famille, son métier ou son niveau, son expérience et son histoire.
// Position en tuiles, z = hauteur en pixels. Le "cerveau" est dans AISystem (combat) et
// WorkSystem (travail), les coups dans CombatSystem.
export class Unit {
  // opts = { role: 'soldier'|'civilian', job, age, sex, parents }
  constructor(type, x, y, level = 1, opts = {}) {
    this.id = NEXT_ID++;
    this.type = type;
    this.faction = type.faction;
    this.persona = rollPersonality();
    if (opts.sex) this.persona.sex = opts.sex;
    this.name = pick(this.persona.sex === 'female' && type.namesF ? type.namesF : type.names);
    this.role = opts.role || 'soldier';
    this.job = opts.job || null;
    this.age = opts.age ?? (this.role === 'soldier' ? 17 + Math.floor(Math.random() * 14) : 18 + Math.floor(Math.random() * 22));
    const life = type.life || [58, 24]; // elfes, nains, démons, morts-vivants : bien plus longtemps
    this.lifespan = life[0] + Math.floor(Math.random() * life[1]);
    this.parents = opts.parents || [];
    this.children = [];
    this.home = null;      // campement (puis village)
    this.load = null;      // ce qu'il porte : wood, stone, iron, gold, food
    this.task = null;      // travail en cours
    this.civSeed = Math.floor(Math.random() * 4);
    // ---- Nemesis : histoire de l'individu
    this.renown = 0;
    this.epithet = null;
    this.epithetRank = null; // (anciennes sauvegardes)
    this.epithetId = null;   // surnom porté (rang : Nemesis.EPITHETS)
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
    this.ruler = null;     // royaume dont il est le souverain
    this.slave = null;     // esclave : { master, by, since, submission, origin, from }
    this.formerSlave = null; // ancien esclave : { kingdom, place, by }
    this.raid = null;      // chasse aux esclaves en cours
    this.clan = null;      // nom de famille (hérité du père)
    this.refreshVariant();
    this.gz = 0;           // hauteur du sol sous ses pieds (px)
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
    // Tous les champs posés plus tard par les systèmes, déclarés ici dans le même ordre pour
    // tout le monde : sans ça, chaque individu avait sa propre « forme » d'objet pour le moteur
    // JavaScript (684 formes pour 734 individus) et chaque lecture de champ était lente.
    // (undefined, comme un champ absent : rien ne change pour le jeu ni pour les sauvegardes ;
    //  un champ nouveau posé sur un individu s'ajoute à cette liste)
    this._tmK = this._tm = this._gc = this.queen = this.bonds = this.taskWait = this.progD = this.progT = this.noPath =
    this.path = this.pathGoal = this.pathGX = this.pathGY = this.pathT = this.stuckT = this.loadN =
    this.steerSide = this.backHome = this.fleeT = this.shoutT = this._onT = this._on = this.wxD =
    this.wxT = this.spouse = this.lover = this.married = this.longing = this.forbidden =
    this.ambition = this._blkT = this._blkO = this._blk = this._lk = this._lkG = this._lkV =
    this.koChoice = this.koT = this.escapeT = this.still = this._fe = this._feT = this.lastBirth =
    this.aboard = this.front = this.runTo = this.achieved = this.mission = this._seeT = this.grief =
    this.taunted = this.widowOf = this.mourn = this.cargo = this.plotOn = this.duel = this.siegeOn =
    this.trueFather = this.bastard = this.converted = this.sweetheart = this.pineT = this.sorrow =
    this.duelT = this.faithfulTo = this.mastery = this.adoptedBy = this.regrets = this._kite =
    this._siegeNo = this._fD = this._fG = this._fH = this._fK = this._fL = this._fM = this._fV =
    this._fl = this.booty = this.mount = this.traitor = this.wallTarget = this.rebel =
    this._horseComing = this.band = this.outlaw = this.outlawWhy = this.outlawT =
    this.priest = this.prophet = this._act = this._fk = undefined; // foi : prêtre, prophète, geste lu par le dieu
  }

  get displayName() { return this.epithet ? `${this.name} ${this.epithet}` : this.name; }

  // Apparence propre à l'individu (sexe, cicatrices, charge) : clé de cache des sprites.
  refreshVariant() {
    const fem = this.persona.sex === 'female';
    const crown = !!this.ruler, chains = !!this.slave;
    this.variant = { fem, crown, chains, scars: this.scars.slice(), load: this.load, key: `${fem ? 'f' : 'm'}${crown ? 'K' : ''}${chains ? 'C' : ''}${this.scars.join('.')}${this.load ? '+' + this.load : ''}` };
  }

  // Modèle et équipement : soldat de son niveau, ou villageois de son âge et de son métier.
  refreshLook() {
    this.gfx = this.role === 'soldier'
      ? soldierGfx(this.type, this.level, this.persona.size)
      : civGfx(this.type, { sex: this.persona.sex, age: this.ageGroup, job: this.job, seed: this.civSeed, slave: this.role === 'slave' }, this.persona.size);
  }

  setLoad(load) {
    if (this.load === load) return;
    this.load = load;
    this.refreshVariant();
    if (this.state === 'walk') this.setAnim(load ? 'carry' : 'walk');
  }

  addScar(s) {
    if (!this.scars.includes(s)) this.scars.push(s);
    this.refreshVariant();
  }

  get ageGroup() { return this.age < ADULT_AT ? 'child' : this.age >= Math.max(ELDER_AT, this.lifespan - 25) ? 'elder' : 'adult'; }
  // villageois ou esclave : ils travaillent et fuient le danger, ils ne se battent pas
  get isCivilian() { return this.role !== 'soldier'; }
  get isSlave() { return this.role === 'slave'; }

  get sx() { return (this.x - this.y) * 16; }
  // y écran au niveau du sol (le relief soulève le personnage)
  get sy() { return (this.x + this.y) * 8 - this.gz; }
  get title() {
    const f = this.persona.sex === 'female' ? 1 : 0;
    if (this.role === 'soldier') return this.type.levels[this.level - 1].title;
    if (this.role === 'slave') return 'Esclave';
    if (this.ageGroup !== 'adult') return AGE_LABEL[this.ageGroup][f];
    if (this.mission) return this.mission.kind === 'envoy' ? 'Émissaire' : f ? 'Exploratrice' : 'Explorateur';
    if (this.priest) return priestTitle(this);
    if (!JOBS[this.job]) return 'Villageois';
    // maître de son métier (ambition réalisée)
    return this.mastery === this.job ? `${f ? 'Maîtresse' : 'Maître'} ${JOBS[this.job].label[f].toLowerCase()}` : JOBS[this.job].label[f];
  }
  get moves() { return this.role === 'soldier' ? this.type.levels[this.level - 1].moves : ['brawl']; }
  get nextXp() { return this.level < MAX_LEVEL ? LEVEL_XP[this.level] : null; }
  // (gardé sur l'individu : lu à chaque pas par l'IA)
  get temper() {
    const k = this.persona.temper;
    if (this._tmK !== k) { this._tmK = k; this._tm = TEMPERAMENTS[k]; }
    return this._tm;
  }
  get size() { return SIZES[this.persona.size]; }
  get traitLabels() { return this.persona.traits.map((t) => TRAITS[t].label); }

  // Multiplicateurs du moment (fureur, rage).
  // armes du royaume (bronze, fer, acier : systems/Tech.js)
  get damageMul() { const k = this.home && this.home.kingdom; return (this.buff ? this.buff.damage : 1) * (this.raging ? 1.35 : 1) * this.morale * (k && this.role === 'soldier' ? k.bonus.atk : 1); }
  // en campagne, les chevaux de la colonie portent les guerriers (systems/Fauna.js recense _horses)
  get speedMul() { return (this.buff ? this.buff.speed : 1) * (this.raging ? 1.15 : 1) * (this.mount ? (this.type.horseFolk ? 1.6 : 1.45) : this.raid && this.home && this.home._horses ? 1.2 : 1); }

  setLevel(level) {
    const ratio = this.maxHp ? this.hp / this.maxHp : 1;
    this.level = Math.max(1, Math.min(MAX_LEVEL, level));
    this.stats = applyPersonality(statsAt(this.type, this.role === 'soldier' ? this.level : 1), this.persona);
    if (this.role !== 'soldier') {
      // un villageois n'est pas un guerrier (et un enfant encore moins)
      const k = this.ageGroup === 'child' ? 0.4 : this.ageGroup === 'elder' ? 0.55 : 0.7;
      const s = this.stats;
      s.hp = Math.round(s.hp * k * 0.7);
      s.damage = [s.damage[0] * 0.35, s.damage[1] * 0.35];
      s.armor = 0; s.block = 0;
      s.speed *= this.ageGroup === 'adult' ? 0.9 : 0.75;
      if (this.role === 'slave') s.speed *= 0.8; // les fers aux chevilles
    }
    const kb = this.home && this.home.kingdom && this.home.kingdom.bonus; // médecine, acier
    if (kb && kb.hp !== 1) this.stats.hp = Math.round(this.stats.hp * kb.hp);
    if (this.queen) { this.stats.hp *= 6; this.stats.armor += 4; this.stats.speed = 0; } // reine des fourmis : énorme, immobile
    this.maxHp = this.stats.hp;
    this.refreshLook();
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
    if (s === 'walk') this.setAnim(this.load ? 'carry' : 'walk');
    else if (s === 'idle') this.setAnim('idle');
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
    // un corps au sol, animation finie : il n'y a plus qu'à compter le temps (des centaines
    // de morts après une grande bataille ne coûtent presque plus rien)
    if (this.still) { this.deadTime += dt; return; }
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
        if (Math.random() < 0.6) game.effects.ghost(game.sprites.forUnit(this), this.sx, this.sy - this.z);
      }
    }

    // contourne l'eau, les murs et les maisons (arbres et rochers se traversent) ; ne traverse jamais un obstacle
    const w = game.world;
    // pris dans un obstacle (une maison ou un rempart bâti sur sa case) : il en sort
    if (this.z <= 0.5 && !w.walkable(this.x, this.y)) {
      const out = w.nearestWalkable(this.x, this.y, 3);
      if (out) {
        const dx = out.x - this.x, dy = out.y - this.y, d = Math.hypot(dx, dy) || 1, st = Math.min(d, 3 * dt);
        this.x += (dx / d) * st;
        this.y += (dy / d) * st;
      }
    }
    if (this.vx || this.vy) {
      const st = w.steer(this.x, this.y, this.vx, this.vy, this.steerSide || 1);
      if (st) { this.vx = st[0]; this.vy = st[1]; if (st[2]) this.steerSide = st[2]; }
    }
    // les routes : on y va plus vite, et en marchant on les trace (sentiers, puis chemins)
    let rs = 1;
    if ((this.vx || this.vy) && this.z <= 0.5) {
      rs = w.roadSpeed(this.x, this.y);
      if (this.alive && Math.random() < dt * 1.6) w.wear(this.x, this.y, this.job === 'merchant' ? 3 : 1);
    }
    const nx = this.x + (this.vx * rs + this.kx) * dt, ny = this.y + (this.vy * rs + this.ky) * dt;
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

    const meta = animMeta(this.gfx.model, this.anim);
    this.animTime += dt * this.animSpeed;
    // (même calcul que frameAt, sans objet neuf : appelé pour chacun à chaque pas)
    const fi = Math.floor(this.animTime * meta.fps);
    const index = meta.once ? Math.min(meta.frames - 1, fi) : fi % meta.frames, fDone = meta.once && fi >= meta.frames;
    this.frame = index;
    if (this.state === 'attack' && this.move) {
      const hits = this.move.hits;
      while (this.hitIdx < hits.length && index >= hits[this.hitIdx].f) {
        game.combat.resolveHit(this, this.move, hits[this.hitIdx]);
        this.hitIdx++;
        if (!this.alive) return;
      }
    }
    if (fDone && this.state === 'dead' && !this.alive && !this.ko && this.z <= 0 && this.vz === 0 && Math.abs(this.kx) + Math.abs(this.ky) < 0.05) this.still = true;
    if (fDone && (this.state === 'attack' || this.state === 'hurt' || this.state === 'cheer')) {
      if (this.state === 'attack' && this.temper.backoff) this.backoff = 0.7;
      this.state = 'idle';
      this.move = null;
      this.setAnim('idle');
    }
  }
}
