import { KINGDOM_COLORS, kingdomName } from './names.js';
import { FACTIONS } from './factions.js';
import { bonusOf } from './tech.js';

let NEXT_KINGDOM = 1;
export function reserveKingdomIds(max) { NEXT_KINGDOM = Math.max(NEXT_KINGDOM, max + 1); }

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
    // le premier royaume d'un peuple prend la couleur de son peuple, les suivants une couleur libre
    const free = KINGDOM_COLORS.filter((c) => !used.includes(c[0]));
    const own = free.find((c) => c[0] === FACTIONS[type.faction].color);
    const c = own || (free.length ? free[(this.id * 7) % free.length] : KINGDOM_COLORS[this.id % KINGDOM_COLORS.length]);
    this.color = c[0];
    this.banner = c.slice(1);
    this.king = null;
    this.founded = 0;              // année de fondation
    this.kings = [];               // lignée des souverains (noms)
    this.player = false;
    this.policy = {};
    this.fallen = false;
    this.captains = [];            // les guerriers les plus en vue (tableau de hiérarchie)
    // savoir (systems/Tech.js) : âge, techniques connues, recherche en cours
    this.age = 0;
    this.techs = [];
    this.lore = 0;
    this.research = null;
    this.ages = [];                // { age, year } : quand chaque âge a été atteint
    // commerce (systems/Trade.js) : valeur échangée cette année et l'an dernier, or gagné
    this.tradeY = 0;
    this.tradeLast = 0;
    this.tradeGold = 0;
    // champs posés plus tard par les systèmes : déclarés ici, même « forme » d'objet pour tous
    this.hive = this._bonus = this._rc = this._rcG = this._ports = this.bankLast = this.known =
    this.marchCd = this.faith = undefined; // faith : culte, ferveur, croyances (systems/Faith.js)
  }

  // effets cumulés des techniques (cache, refait à chaque découverte)
  get bonus() { return this._bonus || (this._bonus = bonusOf(this.techs || [])); }

  get alive() { return !this.fallen; }

  get population() { return this.settlements.reduce((n, s) => n + s.population, 0); }

  // les habitants libres (les esclaves sont comptés à part)
  members() {
    const out = [];
    for (const s of this.settlements) for (const m of s.members) if (m.alive && !m.slave) out.push(m);
    return out;
  }

  slaves() {
    const out = [];
    for (const s of this.settlements) for (const m of s.members) if (m.alive && m.slave) out.push(m);
    return out;
  }

  get kingTitle() {
    const f = this.king && this.king.persona.sex === 'female';
    return ({ knight: ['Roi', 'Reine'], samurai: ['Shogun', 'Shogun'], goblin: ['Grand Chef', 'Grande Cheffe'], orc: ['Chef de guerre', 'Cheffe de guerre'], bear: ['Grand Ancien', 'Grande Ancienne'], roman: ['Empereur', 'Impératrice'], ottoman: ['Sultan', 'Sultane'], viking: ['Roi de la mer', 'Reine de la mer'], elf: ['Haut-Roi', 'Haute-Reine'], dwarf: ['Roi sous la montagne', 'Reine sous la montagne'], lizard: ['Seigneur sang-froid', 'Dame sang-froid'], egypt: ['Pharaon', 'Pharaonne'], mongol: ['Grand Khan', 'Grande Khatoun'], undead: ['Roi-Liche', 'Reine-Liche'], demon: ['Roi des démons', 'Reine des démons'], insect: ['Roi de l’essaim', 'Reine de l’essaim'] }[this.type.id] || ['Roi', 'Reine'])[f ? 1 : 0];
  }
}
