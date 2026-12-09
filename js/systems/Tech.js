import { AGES, TECHS, TECH_KEYS, CULTURE } from '../entities/tech.js';
import { laws } from '../core/laws.js';

// Le savoir des royaumes : chaque royaume amasse du savoir au fil de l'année (habitants,
// villages, commerce, or des coffres avec la banque), le verse dans la recherche en cours,
// découvre la technique, en choisit une autre (selon les goûts de son peuple), et passe à
// l'âge suivant quand il maîtrise assez de techniques du sien. Une recrue entre dans l'armée
// au niveau de son âge (équipement de bronze, de fer, d'acier…).
const TICK = 1;            // secondes entre deux versements de savoir
const YEAR = 60;

export class Tech {
  constructor(game) {
    this.game = game;
    this.t = 0;
    game.bus.on('newYear', () => this.year());
  }

  // ---------------------------------------------------------------- lecture (autres systèmes)
  has(k, key) { return !!(k && k.techs && k.techs.includes(key)); }
  of(u) { return u && u.home && u.home.kingdom; }
  bonus(k) { return k ? k.bonus : NONE; }
  // bonus d'une case (le royaume qui la possède) : pousse des champs…
  bonusAt(i) {
    const g = this.game, own = g.world.owner[i];
    const c = own && g.kingdoms.byId.get(own);
    return c && !c.dead && c.kingdom ? c.kingdom.bonus : NONE;
  }

  // ---------------------------------------------------------------- savoir
  // Savoir gagné par an (affiché dans le panneau des royaumes).
  rate(k) {
    let villages = 0;
    for (const s of k.settlements) if (!s.dead && s.isVillage) villages++;
    const b = k.bonus;
    return (1.5 + k.population * 0.22 + villages * 1.2 + (k.tradeLast || 0) * 0.04 + (k.bankLast || 0) * 0.5) * b.lore;
  }

  update(dt) {
    this.t += dt;
    if (this.t < TICK) return;
    const step = this.t;
    this.t = 0;
    for (const k of this.game.kingdoms.list) {
      if (k.fallen) continue;
      init(k);
      if (!k.research) this.choose(k);
      k.lore += this.rate(k) * (step / YEAR) * laws.lore;
      const T = k.research && TECHS[k.research];
      if (T && k.lore >= T.cost) { k.lore -= T.cost; this.learn(k, k.research); }
    }
  }

  // Prochaine recherche : une technique de son âge (ou d'avant) dont on a les préalables,
  // tirée selon les goûts du peuple ; celles de l'âge en cours d'abord.
  choose(k) {
    const pool = this.available(k);
    if (!pool.length) { k.research = null; return; }
    const taste = CULTURE[k.type.id] || {};
    let sum = 0;
    const w = pool.map((key) => { const v = (taste[key] || 1) * (TECHS[key].age < k.age ? 1.6 : 1); sum += v; return v; });
    let r = Math.random() * sum, i = 0;
    while (i < pool.length - 1 && (r -= w[i]) > 0) i++;
    k.research = pool[i];
  }

  available(k) {
    return TECH_KEYS.filter((key) => {
      const T = TECHS[key];
      return T.age <= k.age && !k.techs.includes(key) && (!T.needs || T.needs.every((n) => k.techs.includes(n)));
    });
  }

  learn(k, key) {
    const g = this.game;
    if (k.techs.includes(key)) return;
    k.techs.push(key);
    k._bonus = null;
    k.research = null;
    g.bus.emit('tech', { kind: 'learn', k, tech: key });
    const cap = k.capital;
    if (cap && !cap.dead) {
      const w = g.world, sx = (cap.tx - cap.ty) * 16, sy = (cap.tx + cap.ty + 1) * 8 - w.level(cap.tx, cap.ty) * 8;
      g.effects.text(sx, sy - 52, TECHS[key].name, '#bfe3ff');
      g.effects.sparkle(sx, sy - 30, ['#bfe3ff', '#ffffff', '#ffe07a'], 14);
    }
    // assez de techniques de son âge : on passe au suivant
    const A = AGES[k.age];
    if (k.age < AGES.length - 1 && k.techs.filter((t) => TECHS[t].age === k.age).length >= A.need) this.ageUp(k);
    this.rearm(k);
    this.choose(k);
  }

  ageUp(k) {
    const g = this.game;
    k.age++;
    k.ages = k.ages || [];
    k.ages.push({ age: k.age, year: g.clock.year });
    g.bus.emit('tech', { kind: 'age', k, age: k.age });
    for (const s of k.settlements) {
      if (s.dead) continue;
      const w = g.world, sx = (s.tx - s.ty) * 16, sy = (s.tx + s.ty + 1) * 8 - w.level(s.tx, s.ty) * 8;
      if (s === k.capital) g.effects.text(sx, sy - 64, `${AGES[k.age].name} !`, AGES[k.age].col, true);
      g.effects.sparkle(sx, sy - 24, ['#ffe07a', '#ffffff', AGES[k.age].col], 26);
    }
  }

  // Le niveau d'une recrue selon les armes du royaume ; les soldats en dessous sont rééquipés.
  recruitLevel(k) { return k ? k.bonus.recruit : 1; }

  rearm(k) {
    const lv = k.bonus.recruit, g = this.game;
    for (const m of k.members()) {
      if (m.role !== 'soldier' || m.level >= lv) continue;
      m.setLevel(lv);
      m.hp = m.maxHp;
      g.effects.sparkle(m.sx, m.sy - 20, ['#ffe07a', '#ffffff'], 6);
    }
  }

  // Chaque année : bilan du commerce, or des coffres versé au savoir (banque).
  year() {
    for (const k of this.game.kingdoms.list) {
      if (k.fallen) continue;
      init(k);
      k.tradeLast = k.tradeY || 0;
      k.tradeY = 0;
      k.bankLast = 0;
      if (k.bonus.bank && k.capital && !k.capital.dead) {
        const S = k.capital.stock, n = Math.min(12, Math.floor((S.gold || 0) / 2));
        S.gold = (S.gold || 0) - n;
        k.bankLast = n;
      }
    }
  }
}

const NONE = { atk: 1, hp: 1, grow: 1, herd: 1, build: 1, lore: 1, wall: 1, gold: 1, range: 1, siege: 1, births: 1, life: 0, recruit: 1, bank: 0 };

// champs du savoir (royaumes d'une ancienne sauvegarde ou tout juste fondés)
function init(k) {
  if (!k.techs) k.techs = [];
  if (k.age == null) k.age = 0;
  if (k.lore == null) k.lore = 0;
}
