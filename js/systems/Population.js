import { Unit } from '../entities/Unit.js';
import { ADULT_AT, ELDER_AT, rollJob } from '../entities/jobs.js';
import { pick, rand } from '../core/rng.js';

// La vie qui passe, façon WorldBox :
//  - naissances tout au long de l'année : chaque couple du village peut avoir un enfant
//    (une mère attend une demi-année entre deux), tant qu'il reste de la place dans les
//    maisons et de la nourriture dans les réserves ; certains peuples sont plus féconds ;
//  - l'armée : chaque village enrôle une part de ses adultes (selon le peuple, le goût de
//    la guerre du souverain, et davantage en temps de guerre) ; quand il manque des
//    guerriers, des villageois prennent les armes ;
//  - une fois par an : les enfants deviennent adultes, les anciens, la mort de vieillesse.
const BIRTH_FOOD = 1;          // nourriture prise dans la réserve pour une naissance
const MOTHER_REST = 30;        // secondes de jeu entre deux enfants d'une même mère
const CHECK = 2;               // secondes entre deux passages
const BIRTH_RATE = 0.045;      // chance par couple et par passage (≈ 1 enfant par an et par couple)

export const FERTILITY = { goblin: 1.5, orc: 1.2, knight: 1, samurai: 0.9, bear: 0.7 };
export const ARMY_SHARE = { orc: 0.4, goblin: 0.35, samurai: 0.35, knight: 0.3, bear: 0.3 };
const WARLIKE = { berserk: 0.15, cruel: 0.12, brave: 0.1, careful: 0, calm: -0.03, coward: -0.05 };

export class Population {
  constructor(game) {
    this.game = game;
    this.t = 0;
    game.bus.on('newYear', () => this.year());
  }

  update(dt) {
    this.t += dt;
    if (this.t < CHECK) return;
    this.t = 0;
    for (const c of this.game.camps) if (!c.dead) { this.births(c); this.enlist(c); }
  }

  // ---------------------------------------------------------------- naissances
  births(c) {
    const now = this.game.time, members = [...c.members].filter((m) => m.alive);
    // un petit campement trouve toujours de quoi nourrir un nouveau-né ; ensuite il faut des réserves
    if (members.length >= c.cap || (c.stock.food < BIRTH_FOOD && members.length >= 6)) return;
    const adults = members.filter((m) => m.ageGroup === 'adult' && !m.slave && !m.raid);
    let men = adults.filter((m) => m.persona.sex === 'male');
    // pas d'homme au village : un homme d'un autre village du royaume (les familles voyagent)
    if (!men.length && c.kingdom) men = c.kingdom.members().filter((m) => m.alive && m.persona.sex === 'male' && m.ageGroup === 'adult' && !m.raid).slice(0, 1);
    const women = adults.filter((m) => m.persona.sex === 'female' && m.age < 46 && (m.lastBirth == null || now - m.lastBirth > MOTHER_REST));
    const couples = Math.min(men.length, women.length);
    if (!couples) return;
    const p = Math.min(0.5, BIRTH_RATE * (FERTILITY[c.type.id] || 1) * couples);
    if (Math.random() < p) {
      // le père : de préférence celui qui a déjà des enfants avec elle
      const mother = pick(women);
      const prev = mother.children.flatMap((ch) => (ch.parents || [])).find((x) => x !== mother && x.alive && men.includes(x));
      this.birth(c, mother, prev || pick(men));
    }
  }

  birth(c, mother, father) {
    const g = this.game;
    c.stock.food = Math.max(0, c.stock.food - BIRTH_FOOD);
    mother.lastBirth = g.time;
    const child = new Unit(mother.type, c.x + rand(-1, 1), c.y + rand(-1, 1), 1, { role: 'civilian', age: 0, parents: [mother, father] });
    // un prénom que personne ne porte déjà au campement (ni ses parents)
    const taken = new Set([...c.members].map((m) => m.name));
    const names = child.persona.sex === 'female' && child.type.namesF ? child.type.namesF : child.type.names;
    for (let i = 0; i < 12 && taken.has(child.name); i++) child.name = pick(names);
    const spot = g.world.nearestWalkable(child.x, child.y, 3);
    if (!spot) return;
    child.x = spot.x;
    child.y = spot.y;
    child.z = 0;
    child.gz = g.world.groundZ(child.x, child.y);
    child.home = c;
    child.clan = father.clan || mother.clan;
    c.members.add(child);
    mother.children.push(child);
    father.children.push(child);
    g.units.push(child);
    g.effects.sparkle(child.sx, child.sy, ['#ffe07a', '#ffffff', '#ffb0c8'], 12);
    g.bus.emit('life', { kind: 'birth', u: child, mother, father });
  }

  // ---------------------------------------------------------------- l'armée
  // Combien de guerriers ce village veut-il ? Une part de ses adultes libres.
  armyTarget(c) {
    const k = c.kingdom, g = this.game;
    let adults = 0;
    for (const m of c.members) if (m.alive && !m.slave && m.ageGroup === 'adult') adults++;
    let share = ARMY_SHARE[c.type.id] || 0.3;
    const king = k && k.king;
    if (king && king.alive) share += (WARLIKE[king.persona.temper] || 0) + Math.min(0.1, king.level * 0.012);
    if (k && g.diplomacy.relationsOf(k).some((r) => r.state === 'war')) share += 0.15;
    return Math.max(adults >= 2 ? 1 : 0, Math.round(adults * Math.min(0.6, share)));
  }

  enlist(c) {
    const g = this.game;
    let soldiers = 0;
    for (const m of c.members) if (m.alive && m.role === 'soldier') soldiers++;
    if (soldiers >= this.armyTarget(c)) return;
    // les plus belliqueux d'abord ; on garde au moins un bâtisseur et le chef à son poste
    const civ = [...c.members].filter((m) => m.alive && m.role === 'civilian' && m.ageGroup === 'adult' && !m.runTo && m !== c.chief);
    const builders = civ.filter((m) => m.job === 'builder').length;
    const pickable = civ.filter((m) => !(m.job === 'builder' && builders <= 1));
    if (pickable.length < 2) return; // il faut bien que quelqu'un travaille
    const pref = (m) => (WARLIKE[m.persona.temper] || 0) + (m.persona.sex === 'male' ? 0.08 : 0) + Math.random() * 0.15;
    const u = pickable.sort((a, b) => pref(b) - pref(a))[0];
    this.toArms(u);
  }

  toArms(u) {
    const g = this.game;
    g.work.release(u);
    u.role = 'soldier';
    u.job = null;
    u.setLevel(1);
    u.hp = u.maxHp;
    g.effects.text(u.sx, u.sy - 40, pick(['Aux armes !', 'Je m\'enrôle !', 'Pour le royaume !']), '#ffe08a');
    g.bus.emit('life', { kind: 'arms', u });
  }

  // ---------------------------------------------------------------- chaque année
  year() {
    const g = this.game;
    for (const u of g.units) {
      if (!u.alive) continue;
      // l'âge a déjà avancé (Time) : on regarde les étapes de la vie
      if (u.age >= u.lifespan) { this.oldDeath(u); continue; }
      if (u.age === ADULT_AT) this.comeOfAge(u);
      else if (u.age === ELDER_AT && u.isCivilian) u.setLevel(u.level);
    }
    // chacun mange
    for (const c of g.camps) {
      const n = [...c.members].filter((m) => m.alive).length;
      c.stock.food = Math.max(0, c.stock.food - Math.floor(n / 3));
    }
  }

  comeOfAge(u) {
    const g = this.game;
    if (u.role !== 'civilian') return; // un enfant esclave reste esclave
    const c = u.home;
    // un jeune sur cinq rêve de gloire et prend les armes tout de suite ; l'enrôlement fera le reste
    if (Math.random() < 0.2) { this.toArms(u); return; }
    const counts = {};
    if (c) for (const m of c.members) if (m.alive && m.job) counts[m.job] = (counts[m.job] || 0) + 1;
    u.job = rollJob(counts);
    u.setLevel(1);
    u.hp = u.maxHp;
    g.bus.emit('life', { kind: 'adult', u });
  }

  oldDeath(u) {
    u.hp = 0;
    u.die();
    u.setAnim('ko', true); // il s'éteint paisiblement, sans blessure
    u.oldAge = true;
    this.game.bus.emit('life', { kind: 'oldage', u });
  }
}
