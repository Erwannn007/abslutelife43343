import { KINGDOM_COLORS, kingdomName } from './names.js';

let NEXT_KINGDOM = 1;

// Royaume (façon WorldBox) : naît avec le premier campement d'un groupe, a une couleur,
// une capitale, ses villages, un souverain. Pensé pour le futur mode gestion :
// `player` marquera le royaume du joueur, `policy` ses choix (guerre, impôts, esclaves…).
export class Kingdom {
  constructor(type, capital, used = []) {
    this.id = NEXT_KINGDOM++;
    this.type = type;              // peuple fondateur (les tribus peuvent devenir mixtes)
    this.faction = type.faction;
    this.capital = capital;
    this.settlements = [capital];
    this.name = kingdomName(type.id, capital.place);
    const free = KINGDOM_COLORS.filter((c) => !used.includes(c[0]));
    const c = (free.length ? free : KINGDOM_COLORS)[(this.id - 1) % (free.length || KINGDOM_COLORS.length)];
    this.color = c[0];
    this.banner = c.slice(1);
    this.king = null;
    this.founded = 0;              // année de fondation
    this.kings = [];               // lignée des souverains (noms)
    this.player = false;
    this.policy = {};
    this.fallen = false;
  }

  get alive() { return !this.fallen; }

  get population() { return this.settlements.reduce((n, s) => n + s.population, 0); }

  members() {
    const out = [];
    for (const s of this.settlements) for (const m of s.members) if (m.alive) out.push(m);
    return out;
  }

  get kingTitle() {
    const f = this.king && this.king.persona.sex === 'female';
    return ({ knight: ['Roi', 'Reine'], samurai: ['Shogun', 'Shogun'], goblin: ['Grand Chef', 'Grande Cheffe'], orc: ['Chef de guerre', 'Cheffe de guerre'], bear: ['Grand Ancien', 'Grande Ancienne'] }[this.type.id] || ['Roi', 'Reine'])[f ? 1 : 0];
  }
}
