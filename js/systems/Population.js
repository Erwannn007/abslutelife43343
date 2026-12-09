import { CONFIG } from '../config.js';
import { Unit } from '../entities/Unit.js';
import { ADULT_AT, ELDER_AT, rollJob } from '../entities/jobs.js';
import { pick, rand } from '../core/rng.js';
import { driveOf } from '../entities/drives.js';
import { laws } from '../core/laws.js';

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
const BIRTH_RATE = 0.06;       // chance par couple et par passage (≈ 1,3 enfant par an et par couple)

export const FERTILITY = { goblin: 1.5, orc: 1.2, knight: 1, samurai: 0.9, bear: 0.7, roman: 1, ottoman: 1.1, viking: 1, elf: 0.6, dwarf: 0.7, lizard: 1.1, egypt: 1.1, mongol: 1.05, undead: 0, demon: 0.3, insect: 1.8 };
export const ARMY_SHARE = { orc: 0.4, goblin: 0.35, samurai: 0.35, knight: 0.3, bear: 0.3, roman: 0.4, ottoman: 0.35, viking: 0.4, elf: 0.3, dwarf: 0.35, lizard: 0.35, egypt: 0.3, mongol: 0.45, undead: 0.5, demon: 0.5, insect: 0.4 };
// L'enfant tient de ses parents : tempérament, traits et carrure (le reste au hasard).
function inherit(child, mother, father) {
  const P = child.persona, roll = Math.random();
  if (roll < 0.35) P.temper = mother.persona.temper;
  else if (roll < 0.7) P.temper = father.persona.temper;
  if (Math.random() < 0.5) P.size = pick([mother, father]).persona.size;
  for (const t of [...mother.persona.traits, ...father.persona.traits]) if (Math.random() < 0.3 && !P.traits.includes(t)) P.traits.push(t);
  if (P.traits.length > 2) P.traits.splice(0, P.traits.length - 2);
}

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
    this.n = (this.n || 0) + 1;
    // monde plein : les naissances ralentissent à partir de 70 % de CONFIG.POP_BUDGET
    let alive = 0;
    for (const u of this.game.units) if (u.alive) alive++;
    const B = CONFIG.POP_BUDGET;
    this.game.crowd = alive / B;
    this.crowdK = Math.max(0, Math.min(1, (B - alive) / (B * 0.3)));
    for (const c of this.game.camps) if (!c.dead) {
      this.births(c);
      this.enlist(c);
      if (this.n % 5 === 0) this.jobs(c);
    }
  }

  // ---------------------------------------------------------------- métiers selon les besoins
  // Comme dans WorldBox, les villageois vont où le village en a besoin : à manger d'abord,
  // puis du bois et de la pierre pour bâtir.
  jobs(c) {
    const g = this.game, civ = [...c.members].filter((m) => m.alive && m.role === 'civilian' && m.ageGroup === 'adult' && !m.load);
    if (civ.length < 2) return;
    const count = (...js) => civ.filter((m) => js.includes(m.job)).length;
    const pop = c.population, S = c.stock;
    const food = count('farmer', 'gatherer', 'fisher', 'hunter', 'herder');
    let want = null;
    // l'hiver, les champs dorment : on chasse ; sinon on sème et on cueille
    if (S.food < 4 + pop && food < Math.max(1, Math.ceil(civ.length / 3))) want = g.clock.isWinter ? (count('hunter') ? 'fisher' : 'hunter') : count('farmer') ? 'gatherer' : 'farmer';
    else if (S.wood < 12 && !count('lumberjack')) want = 'lumberjack';
    else if (S.stone < 6 && !count('miner')) want = 'miner';
    else if (S.wood < 24 && count('lumberjack') < Math.ceil(civ.length / 4)) want = 'lumberjack'; // on bâtit : du bois !
    // un village qui grandit veut son chasseur et son berger (bêtes à dresser alentour)
    let spare = false; // pas urgent : on ne prend que dans un métier où l'on est plusieurs
    if (!want && pop >= 6 && !count('hunter') && Math.random() < 0.3) { want = 'hunter'; spare = true; }
    else if (!want && pop >= 8 && !count('herder') && Math.random() < 0.3) { want = 'herder'; spare = true; }
    if (!want) return;
    // on prend quelqu'un d'un métier où l'on est nombreux (jamais le dernier bâtisseur)
    const by = {};
    for (const m of civ) by[m.job] = (by[m.job] || 0) + 1;
    const FOOD = ['farmer', 'gatherer', 'fisher', 'hunter', 'herder'], forFood = FOOD.includes(want);
    const ok = (m) => {
      if (m.job === want) return false;
      if (m.job === 'merchant') return false;                          // le marchand garde ses caravanes
      if (m.job === 'builder') return by.builder > 1;                  // jamais le dernier bâtisseur
      if (FOOD.includes(m.job)) return !forFood && food >= 2 && S.food > pop; // on mange assez
      if ((m.job === 'lumberjack' && S.wood > 30) || (m.job === 'miner' && S.stone > 20)) return true; // réserve pleine
      return (forFood && !spare) || by[m.job] >= 2 || (!by[want] && !FOOD.includes(m.job) && m.job !== 'builder'); // on ne vide pas un métier pour du bois
    };
    const u = civ.filter(ok).sort((a, b) => (by[b.job] || 0) - (by[a.job] || 0))[0];
    if (!u) return;
    g.work.release(u);
    u.job = want;
    u.setLevel(u.level);
  }

  // ---------------------------------------------------------------- naissances
  births(c) {
    const now = this.game.time, members = [...c.members].filter((m) => m.alive);
    // un petit campement trouve toujours de quoi nourrir un nouveau-né ; ensuite il faut des réserves
    if (members.length >= c.cap) return;
    const hungry = c.stock.food < BIRTH_FOOD && members.length >= 6; // la faim ralentit les naissances
    const adults = members.filter((m) => m.ageGroup === 'adult' && !m.slave && !m.raid);
    let men = adults.filter((m) => m.persona.sex === 'male');
    // pas d'homme au village : un homme d'un autre village du royaume (les familles voyagent)
    if (!men.length && c.kingdom) men = c.kingdom.members().filter((m) => m.alive && m.persona.sex === 'male' && m.ageGroup === 'adult' && !m.raid).slice(0, 1);
    const women = adults.filter((m) => m.persona.sex === 'female' && m.age < 46 && (m.lastBirth == null || now - m.lastBirth > MOTHER_REST));
    if (!men.length || !women.length) return;
    // les couples mariés d'abord (Social) ; hors mariage, c'est bien plus rare
    const wed = (w) => w.spouse && w.spouse.alive && !w.spouse.raid && w.spouse.ageGroup !== 'child';
    const single = men.some((m) => !m.spouse);
    let weight = 0;
    const A = this.game.ambitions, many = (w) => (A.wants(w, 'family') || (w.spouse && A.wants(w.spouse, 'family')) ? 1.4 : 1);
    const ws = women.map((w) => { const k = wed(w) ? many(w) : w.faithfulTo || w.longing || w.forbidden ? 0 : single || w.lover ? 0.2 : 0; weight += k; return k; });
    if (!weight) return;
    // l'hiver, sans laine pour vêtir les petits, on attend le printemps (moins de naissances)
    const cold = this.game.clock.isWinter && !(c.stock.wool > 0);
    const p = Math.min(0.5, BIRTH_RATE * (FERTILITY[c.type.id] ?? 1) * weight * (c.kingdom ? c.kingdom.bonus.births * (c.kingdom.faith && c.kingdom.faith.birthK ? c.kingdom.faith.birthK : 1) : 1)) * (hungry ? 0.3 : 1) * (cold ? 0.5 : 1) * (this.crowdK ?? 1) * laws.births;
    if (Math.random() >= p) return;
    let r = Math.random() * weight, i = 0;
    while (i < women.length - 1 && (r -= ws[i]) > 0) i++;
    const mother = women[i];
    let father, trueFather = null;
    if (wed(mother)) {
      father = mother.spouse;
      // une liaison : l'enfant n'est peut-être pas de son mari…
      if (mother.lover && mother.lover.alive && mother.lover.ageGroup !== 'child' && Math.random() < 0.4) trueFather = mother.lover;
    } else {
      // hors mariage : l'amant, sinon celui qu'elle aime le plus parmi les hommes libres
      const g = this.game, free = men.filter((m) => !m.spouse && !m.faithfulTo && !m.longing);
      father = mother.lover && mother.lover.alive ? mother.lover : free.sort((a, b) => g.social.opinion(mother, b) - g.social.opinion(mother, a))[0] || pick(men);
    }
    this.birth(c, mother, father, trueFather);
  }

  birth(c, mother, father, trueFather = null) {
    const g = this.game;
    c.stock.food = Math.max(0, c.stock.food - BIRTH_FOOD);
    if (g.clock.isWinter && c.stock.wool > 0) c.stock.wool--; // langes de laine
    mother.lastBirth = g.time;
    // un peu plus souvent du sexe qui manque au village
    let men = 0, women = 0;
    for (const m of c.members) if (m.alive && !m.slave && m.ageGroup !== 'elder') m.persona.sex === 'male' ? men++ : women++;
    const sex = Math.random() < (men > women ? 0.65 : men < women ? 0.35 : 0.5) ? 'female' : 'male';
    const child = new Unit(mother.type, c.x + rand(-1, 1), c.y + rand(-1, 1), 1, { role: 'civilian', age: 0, sex, parents: [mother, father] });
    inherit(child, mother, trueFather || father);
    if (trueFather) child.trueFather = trueFather;
    child.setLevel(1);
    child.refreshVariant();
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
    g.social.born(child, mother, trueFather || father);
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
    let share = (ARMY_SHARE[c.type.id] || 0.3) * laws.army;
    const king = k && k.king;
    if (king && king.alive) share += (WARLIKE[king.persona.temper] || 0) + Math.min(0.1, king.level * 0.012);
    const war = k && g.diplomacy.relationsOf(k).some((r) => r.state === 'war');
    if (war) share += 0.15;
    share *= driveOf(c.type).army;
    // un campement qui se bâtit garde ses bras pour le travail (une garde, pas une armée) :
    // l'armée grossit avec le village (grande salle, maisons) ; la guerre fait tout changer
    if (!war) share *= c.isVillage ? Math.min(1, 0.55 + c.count('house') * 0.1) : 0.35;
    // loi « Taille des armées » : au-delà de ×1, le plafond monte aussi (levée en masse, jusqu'à 90 %)
    return Math.max(adults >= 3 ? 1 : 0, Math.round(adults * Math.min(laws.army > 1 ? Math.min(0.9, 0.6 + (laws.army - 1) * 0.1) : 0.6, share)));
  }

  enlist(c) {
    const g = this.game;
    let soldiers = 0;
    for (const m of c.members) if (m.alive && m.role === 'soldier') soldiers++;
    if (soldiers >= this.armyTarget(c)) return;
    // les plus belliqueux d'abord ; on garde au moins un bâtisseur et le chef à son poste
    const civ = [...c.members].filter((m) => m.alive && m.role === 'civilian' && m.ageGroup === 'adult' && !m.runTo && m !== c.chief && m.job !== 'merchant');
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
    // une recrue reçoit les armes de son âge (bronze, fer, acier…)
    u.setLevel(g.tech.recruitLevel(u.home && u.home.kingdom));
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
      if (u.age >= u.lifespan * laws.lifespan + (u.home && u.home.kingdom ? u.home.kingdom.bonus.life : 0)) { this.oldDeath(u); continue; } // médecine
      if (u.age === ADULT_AT) this.comeOfAge(u);
      else if (u.age === ELDER_AT && u.isCivilian) u.setLevel(u.level);
    }
    // un voyageur de son peuple s'installe au village où il manque des hommes ou des femmes
    for (const c of g.camps) if (!c.dead) this.wanderer(c);
    // les défunts quittent la liste des habitants (sinon chaque colonie traînerait tous ses
    // morts depuis sa fondation, et tout ce qui parcourt ses habitants ralentirait d'année en année)
    for (const c of g.camps) for (const m of c.members) if (!m.alive && !m.ko) c.members.delete(m);
    // chacun mange
    for (const c of g.camps) {
      const n = [...c.members].filter((m) => m.alive).length;
      c.stock.food = Math.max(0, c.stock.food - Math.floor(n / 3));
    }
  }

  wanderer(c) {
    const g = this.game, w = g.world;
    if (c.population >= c.cap || FERTILITY[c.type.id] === 0) return; // les morts ne naissent pas
    const ad = [...c.members].filter((m) => m.alive && !m.slave && m.ageGroup === 'adult');
    const men = ad.filter((m) => m.persona.sex === 'male').length, women = ad.length - men;
    // personne de l'autre sexe, ou bien trop peu (moins d'un pour trois)
    const lack = !men || !women ? 0.6 : (Math.min(men, women) * 3 <= Math.max(men, women) ? 0.4 : 0);
    if (Math.random() >= lack) return;
    const sex = men > women ? 'female' : 'male';
    let spot = null;
    for (let k = 0; k < 20 && !spot; k++) {
      const a = rand(0, Math.PI * 2), d = rand(7, 11), x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
      if (x > 1 && y > 1 && x < w.w - 1 && y < w.h - 1 && w.walkable(x, y)) spot = { x, y };
    }
    if (!spot) return;
    const counts = {};
    for (const m of c.members) if (m.alive && m.job) counts[m.job] = (counts[m.job] || 0) + 1;
    const u = new Unit(c.type, spot.x, spot.y, 1, { role: 'civilian', sex, job: rollJob(counts), age: 18 + Math.floor(Math.random() * 12) });
    u.z = 0;
    u.gz = w.groundZ(u.x, u.y);
    u.home = c;
    c.members.add(u);
    g.kingdoms.giveClan(u);
    g.units.push(u);
    g.bus.emit('life', { kind: 'wanderer', u, c });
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
