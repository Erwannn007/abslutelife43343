import { Unit } from '../entities/Unit.js';
import { ADULT_AT, ELDER_AT, rollJob } from '../entities/jobs.js';
import { pick, rand } from '../core/rng.js';

// La vie qui passe, une fois par an : naissances dans les campements, enfants qui
// deviennent adultes (un métier, ou les armes), anciens, morts de vieillesse.
// La nourriture du campement nourrit tout le monde et permet les naissances.
const BIRTH_FOOD = 4;

export class Population {
  constructor(game) {
    this.game = game;
    game.bus.on('newYear', () => this.year());
  }

  year() {
    const g = this.game;
    for (const u of g.units) {
      if (!u.alive) continue;
      // l'âge a déjà avancé (Time) : on regarde les étapes de la vie
      if (u.age >= u.lifespan) { this.oldDeath(u); continue; }
      if (u.age === ADULT_AT) this.comeOfAge(u);
      else if (u.age === ELDER_AT && u.isCivilian) u.setLevel(u.level);
    }
    for (const c of g.camps) {
      const members = [...c.members].filter((m) => m.alive);
      // chacun mange
      c.stock.food = Math.max(0, c.stock.food - Math.floor(members.length / 3));
      const adults = members.filter((m) => m.ageGroup === 'adult' && m.role === 'civilian');
      const men = adults.filter((m) => m.persona.sex === 'male'), women = adults.filter((m) => m.persona.sex === 'female');
      if (!men.length || !women.length || c.stock.food < BIRTH_FOOD || members.length >= c.cap) continue;
      if (Math.random() < 0.8) this.birth(c, pick(women), pick(men));
    }
  }

  birth(c, mother, father) {
    const g = this.game;
    c.stock.food -= BIRTH_FOOD;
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

  comeOfAge(u) {
    const g = this.game;
    if (u.role !== 'civilian') return; // un enfant esclave reste esclave
    const c = u.home;
    const soldiers = c ? [...c.members].filter((m) => m.alive && m.role === 'soldier').length : 0;
    // un tiers des jeunes prend les armes (davantage si le camp n'a pas de défenseurs)
    if (Math.random() < (soldiers < 2 ? 0.5 : 0.25)) {
      u.role = 'soldier';
      u.job = null;
      u.setLevel(1);
      g.bus.emit('life', { kind: 'arms', u });
    } else {
      const counts = {};
      if (c) for (const m of c.members) if (m.alive && m.job) counts[m.job] = (counts[m.job] || 0) + 1;
      u.job = rollJob(counts);
      u.setLevel(1);
      g.bus.emit('life', { kind: 'adult', u });
    }
    u.hp = u.maxHp;
  }

  oldDeath(u) {
    u.hp = 0;
    u.die();
    u.setAnim('ko', true); // il s'éteint paisiblement, sans blessure
    u.oldAge = true;
    this.game.bus.emit('life', { kind: 'oldage', u });
  }
}
