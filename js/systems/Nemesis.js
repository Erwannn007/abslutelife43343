// Système Nemesis : chaque individu a une mémoire, une renommée et des surnoms.
// Un vaincu peut tomber K.O. : son vainqueur l'achève ou l'épargne. Épargné ou laissé
// pour mort, il disparaît… et revient plus tard, balafré, pour se venger.
import { UNIT_TYPES, MAX_LEVEL, LEVEL_XP } from '../entities/unitTypes.js';
import { SCARS } from '../render/models/common.js';
import { rand, pick } from '../core/rng.js';
import { SLAVER } from './Slavery.js';

export const RENOWN_TIERS = [
  { at: 0, label: 'Inconnu' },
  { at: 40, label: 'Connu' },
  { at: 120, label: 'Redouté' },
  { at: 300, label: 'Légendaire' },
];

export function renownTier(u) {
  let k = 0;
  for (let i = 0; i < RENOWN_TIERS.length; i++) if (u.renown >= RENOWN_TIERS[i].at) k = i;
  return k;
}

// Surnoms, du plus prestigieux au plus modeste. Un individu garde le plus prestigieux obtenu
// (l'infamie colle à la peau : « le Traître » passe devant « le Boucher »).
// label : [masculin, féminin], fonction(u), et `people` : variantes propres à un peuple.
// Ajouter un surnom : une entrée ici (son rang = sa place) ; l'individu retient son `id`.
const EPITHETS = [
  // la foi (systems/Faith.js) : le prophète et l'élu passent devant tout
  { id: 'prophet', label: ['le Prophète', 'la Prophétesse'], test: (u) => !!u.prophet },
  { id: 'chosen', label: ['l\'Élu', 'l\'Élue'], test: (u) => (u.deeds.graces || 0) >= 2 },
  { id: 'regicide', label: ['le Régicide', 'la Régicide'], test: (u) => (u.deeds.regicides || 0) > 0 },
  { id: 'kingslayer', label: ['Tueur de rois', 'Tueuse de rois'], test: (u) => (u.deeds.kingKills || 0) > 0,
    people: { samurai: ['Tueur de shoguns', 'Tueuse de shoguns'], mongol: ['Tueur de khans', 'Tueuse de khans'] } },
  { id: 'chainbreaker', label: ['Briseur de chaînes', 'Briseuse de chaînes'], test: (u) => (u.deeds.chainKills || 0) >= 3 },
  { id: 'legendslayer', label: ['Tueur de légendes', 'Tueuse de légendes'], test: (u) => u.deeds.legendKills > 0 },
  { id: 'conqueror', label: ['le Conquérant', 'la Conquérante'], test: (u) => (u.deeds.conquests || 0) >= 2,
    people: { mongol: ['le Fléau des steppes', 'le Fléau des steppes'], roman: ['Imperator', 'Imperatrix'] } },
  { id: 'usurper', label: ["l'Usurpateur", "l'Usurpatrice"], test: (u) => (u.deeds.usurped || 0) > 0 },
  { id: 'avenger', label: ['le Vengeur', 'la Vengeresse'], test: (u) => u.deeds.vengeances > 0 },
  { id: 'traitor', label: ['le Traître', 'la Traîtresse'], test: (u) => !!u.traitor },
  { id: 'giantslayer', label: ['Tueur de géants', 'Tueuse de géants'], test: (u) => u.deeds.giantKills > 0 },
  { id: 'maneater', label: ["Mangeur d'hommes", "Mangeuse d'hommes"], test: (u) => BEASTLY.has(u.type.id) && menKilled(u) >= 6 },
  { id: 'undying', label: ["l'Increvable", "l'Increvable"], test: (u) => u.deeds.returns >= 2,
    people: { undead: ["l'Éternel", "l'Éternelle"] } },
  { id: 'butcher', label: ['le Boucher', 'la Bouchère'], test: (u) => u.kills >= 10,
    people: { samurai: ['Hitokiri', 'Hitokiri'], viking: ['Hache-Sanglante', 'Hache-Sanglante'], undead: ['le Faucheur', 'la Faucheuse'],
      demon: ['le Dévoreur', 'la Dévoreuse'], orc: ['Broyeur de crânes', 'Broyeuse de crânes'], egypt: ["Main d'Anubis", "Main d'Anubis"],
      elf: ['Flèche-Noire', 'Flèche-Noire'], insect: ['le Moissonneur', 'la Moissonneuse'] } },
  { id: 'bane', label: (u) => `Fléau des ${UNIT_TYPES[baneOf(u)].plural}`, test: (u) => !!baneOf(u) },
  { id: 'headhunter', label: ['Coupeur de têtes', 'Coupeuse de têtes'], test: (u) => (u.deeds.chiefKills || 0) >= 2 },
  { id: 'rebel', label: ['le Rebelle', 'la Rebelle'], test: (u) => (u.deeds.revolts || 0) > 0 },
  { id: 'smitten', label: ['le Foudroyé', 'la Foudroyée'], test: (u) => (u.deeds.smitten || 0) > 0 },
  { id: 'scarred', label: ['le Balafré', 'la Balafrée'], test: (u) => u.scars.length > 0 },
  { id: 'slaver', label: ["Chasseur d'esclaves", "Chasseuse d'esclaves"], test: (u) => (u.deeds.captures || 0) >= 6,
    people: { goblin: ['Marchand de chair', 'Marchande de chair'] } },
  { id: 'executioner', label: ['le Bourreau', 'la Bourrelle'], test: (u) => u.deeds.executions >= 3 },
  { id: 'merciful', label: ['le Clément', 'la Clémente'], test: (u) => u.deeds.spares >= 3 },
  { id: 'coward', label: ['le Lâche', 'la Lâche'], test: (u) => u.deeds.flees >= 3 && u.kills <= 1 },
];
const EPITHET_RANK = new Map(EPITHETS.map((e, i) => [e.id, i]));
// anciennes sauvegardes : `epithetRank` était la place dans cette liste-ci
const OLD_EPITHETS = ['chainbreaker', 'legendslayer', 'avenger', 'giantslayer', 'undying', 'butcher', 'bane', 'scarred', 'executioner', 'merciful', 'coward'];

export function epithetRankOf(u) {
  if (u.epithetId) return EPITHET_RANK.get(u.epithetId) ?? Infinity;
  if (u.epithetRank != null && OLD_EPITHETS[u.epithetRank]) return EPITHET_RANK.get(OLD_EPITHETS[u.epithetRank]);
  return Infinity;
}

// peuples « monstrueux » : à force de tuer des gens, on les dit mangeurs d'hommes
const BEASTLY = new Set(['orc', 'bear', 'demon', 'insect', 'lizard', 'goblin']);
function menKilled(u) {
  let n = 0;
  for (const [id, k] of Object.entries(u.deeds.killsByType)) if (!BEASTLY.has(id)) n += k;
  return n;
}

function baneOf(u) {
  for (const [id, n] of Object.entries(u.deeds.killsByType)) if (n >= 5 && id !== u.type.id) return id;
  return null;
}

const KO_CHANCE = 0.35;       // probabilité de tomber K.O. au lieu de mourir
const WAKE_SPARED = 3;        // secondes avant qu'un épargné se relève
const WAKE_LEFT = 10;         // secondes avant qu'un laissé pour mort se relève
// Envie d'achever un vaincu selon le tempérament (sinon il l'épargne).
const FINISH = { cruel: 0.92, berserk: 0.8, brave: 0.55, coward: 0.45, careful: 0.45, calm: 0.3 };

export class Nemesis {
  constructor(game) {
    this.game = game;
    this.returning = []; // { u, at }
  }

  clear() { this.returning.length = 0; }

  emit(kind, data) { this.game.bus.emit('legend', { kind, ...data }); }

  remember(u, kind, other) {
    u.memory.unshift({ kind, name: other.displayName, t: this.game.time });
    if (u.memory.length > 10) u.memory.length = 10;
  }

  addRenown(u, n) {
    const before = renownTier(u);
    u.renown += n;
    const after = renownTier(u);
    if (after > before && after >= 2) this.emit('renown', { u, tier: RENOWN_TIERS[after].label });
  }

  checkEpithet(u) {
    const cur = epithetRankOf(u);
    for (let i = 0; i < EPITHETS.length && i < cur; i++) {
      const e = EPITHETS[i];
      if (!e.test(u)) continue;
      const L = (e.people && e.people[u.type.id]) || e.label;
      u.epithetId = e.id;
      u.epithetRank = null;
      u.epithet = typeof L === 'function' ? L(u) : L[u.persona.sex === 'female' ? 1 : 0];
      this.emit('epithet', { u });
      return;
    }
  }

  // ---- combats
  // un chasseur d'esclaves frappe pour assommer, pas pour tuer (surtout un villageois)
  canKnockOut(t, a) {
    if (t.queen) return false; // la reine des fourmis ne se rend pas
    let p = KO_CHANCE;
    if (a && a.raid && a.raid.kind !== 'war') p = t.isCivilian ? 0.85 : 0.6;
    else if (a && this.game.slavery) p += (SLAVER[a.type.id] || 0) * 0.3;
    return Math.random() < p;
  }

  onKill(a, t) {
    const d = a.deeds;
    d.killsByType[t.type.id] = (d.killsByType[t.type.id] || 0) + 1;
    if (t.level - a.level >= 3) d.giantKills++;
    if (renownTier(t) >= 3) d.legendKills++;
    if (t.ruler && t.ruler.king === t) d.kingKills = (d.kingKills || 0) + 1;
    else if (t.home && t.home.chief === t) d.chiefKills = (d.chiefKills || 0) + 1;
    this.remember(a, 'killed', t);
    this.addRenown(a, 8 + 12 * Math.max(0, t.level - a.level) + t.renown * 0.25);
    if (a.nemesis === t) this.avenged(a, t);
    this.checkEpithet(a);
  }

  knockOut(t, a) {
    t.alive = false;
    t.ko = true;
    t.koT = 0;
    t.koBy = a;
    t.sparedBy = null;
    t.state = 'ko';
    t.setAnim('ko', true);
    t.vx = t.vy = 0;
    t.target = null;
    t.buff = null;
    t.bleed = null;
    this.game.effects.text(t.sx, t.sy - 30, 'K.O.', '#ffe08a', true);
    this.remember(t, 'ko_by', a);
    if (a) {
      this.addRenown(a, 4 + 6 * Math.max(0, t.level - a.level));
      a.pendingKO = t; // il décidera bientôt : achever ou épargner
    }
  }

  // Le vainqueur choisit le sort du vaincu.
  decide(a, t) {
    let p = (FINISH[a.persona.temper] ?? 0.5) - this.game.faith.mercyLean(a); // un dieu clément retient la lame
    if (t.renown > a.renown) p += 0.15;           // un trophée à prendre
    if (a.nemesis === t) p = 1;                   // pas de pitié pour son ennemi juré
    if (a.duel === t || t.duel === a) return 'finish'; // un duel pour le trône se finit à mort
    if (t.sparedBy === a) p += 0.3;               // on ne fait pas grâce deux fois
    // l'enchaîner ? (esclavage : selon le peuple, le tempérament, une chasse en cours)
    if (a.nemesis !== t && this.game.slavery && this.game.slavery.wantsCapture(a, t)) return 'capture';
    return Math.random() < Math.min(1, p) ? 'finish' : 'spare';
  }

  execute(a, t) {
    a.deeds.executions++;
    this.game.effects.text(a.sx, a.sy - 42, pick(['Meurs !', 'Fini.', 'Pas de pitié !']), '#ff6a5a');
    this.game.combat.kill(t, a, { noKO: true, executed: true });
    this.addRenown(a, 5);
    this.checkEpithet(a);
  }

  spare(a, t) {
    t.sparedBy = a;
    a.deeds.spares++;
    this.remember(t, 'spared_by', a);
    this.remember(a, 'spared', t);
    this.addRenown(a, 3);
    this.game.effects.text(a.sx, a.sy - 42, pick(['Vis… et souviens-toi de moi.', "Pas aujourd'hui.", 'Rentre chez toi.', 'Tu ne vaux pas ma lame.']), '#bfe3ff');
    this.emit('spare', { a, t });
    this.checkEpithet(a);
  }

  avenged(a, t) {
    a.deeds.vengeances++;
    a.nemesis = null;
    this.remember(a, 'avenged', t);
    this.addRenown(a, 40);
    this.emit('vengeance', { u: a, t });
  }

  // ---- réveil, fuite, retour
  update(dt) {
    const g = this.game;
    for (const u of g.units) {
      if (!u.ko) continue;
      u.koT += dt;
      if (u.koT >= (u.sparedBy ? WAKE_SPARED : WAKE_LEFT)) this.wake(u);
    }
    for (let i = this.returning.length - 1; i >= 0; i--) {
      if (g.time >= this.returning[i].at) { this.comeBack(this.returning[i].u); this.returning.splice(i, 1); }
    }
  }

  // Il se relève et s'enfuit en boitant loin des combats, puis disparaît.
  wake(u) {
    u.ko = false;
    u.alive = true;
    u.escaping = true;
    u.escapeT = 5;
    u.hp = Math.max(1, u.maxHp * 0.2);
    u.state = 'idle';
    u.setAnim('walk');
    this.game.effects.text(u.sx, u.sy - 34, '…', '#cfd6e4');
  }

  // Hors de vue : il disparaît du monde (et reviendra).
  vanish(u) {
    this.game.effects.dust(u.sx, u.sy, 8);
    u.remove = true;
    u.escaping = false;
    this.returning.push({ u, at: this.game.time + rand(35, 90) });
    this.emit('vanish', { u, by: u.sparedBy || u.koBy });
  }

  comeBack(u) {
    const g = this.game;
    if (!g.world) return;
    // une nouvelle cicatrice, parfois plus fort qu'avant
    const free = Object.keys(SCARS).filter((s) => !u.scars.includes(s));
    if (free.length) u.addScar(pick(free));
    if (Math.random() < 0.5 && u.level < MAX_LEVEL) { u.setLevel(u.level + 1); u.xp = Math.max(u.xp, LEVEL_XP[u.level - 1]); }
    const foe = u.sparedBy || u.koBy;
    u.nemesis = foe && foe.alive && !foe.remove ? foe : null;
    u.deeds.returns++;
    u.remove = false;
    u.alive = true;
    u.ko = false;
    u.escaping = false;
    u.hp = u.maxHp;
    u.state = 'idle';
    u.setAnim('idle', true);
    u.target = null;
    u.taunted = false;
    u.z = 0;
    // il revient d'un endroit praticable, plutôt près de son ennemi juré
    const w = g.world, near = u.nemesis || u;
    let spot = null;
    for (let i = 0; i < 200 && !spot; i++) {
      const r = i < 120 ? rand(6, 12) : rand(2, w.w);
      const a = rand(0, Math.PI * 2);
      const x = near.x + Math.cos(a) * r, y = near.y + Math.sin(a) * r;
      if (w.walkable(x, y)) spot = { x, y };
    }
    if (!spot) return;
    u.x = spot.x;
    u.y = spot.y;
    u.gz = w.groundZ(u.x, u.y);
    this.remember(u, 'returned', u);
    this.addRenown(u, 15);
    this.checkEpithet(u);
    g.units.push(u);
    g.effects.dust(u.sx, u.sy, 10);
    this.emit('return', { u, foe: u.nemesis });
  }
}
