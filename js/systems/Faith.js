import { OBJ, OBJECTS } from '../world/objects.js';
import { TILES } from '../world/tiles.js';
import { rand, pick } from '../core/rng.js';
import { laws } from '../core/laws.js';

// La foi : TU es leur dieu. Chaque royaume a un culte, et tout ce que tu fais (foudre, soin,
// fureur, élévation, bénédiction, plantes) est lu comme un signe. Ils cherchent à te plaire :
//  - ferveur (`devotion`, 0–100) : la foi du peuple ; monte avec les miracles, les autels, un
//    prophète ; baisse quand tu te tais longtemps ou que tu ignores leurs prières (doute) ;
//  - faveur (`favor`, -100–100) : ce qu'ils croient que tu penses d'eux. Foudroyés, ils se
//    croient maudits et cherchent à t'apaiser (offrandes, sacrifices, et parfois ils accusent
//    leur souverain) ; bénis, ils travaillent et font des enfants avec ardeur ;
//  - crainte (`fear`) : la foudre fait trembler ;
//  - croyances (`creed`) : ce qu'ils pensent que tu aimes, appris de tes gestes. Frapper ceux qui
//    font la guerre leur apprend que tu veux la paix, bénir ceux qui travaillent que tu aimes le
//    travail, etc. Ils changent de conduite pour te plaire (guerres, travail, naissances,
//    clémence, sacrifices, offrandes) ;
//  - prières (`prayer`) : une demande précise (guérir le souverain, la victoire sur un ennemi,
//    délivrer d'une bande, bénir un champion, faire pousser les récoltes, un signe). Exaucée :
//    miracle, sanctuaire, foi ravivée. Ignorée : doute.
//  - rites : prières autour de l'autel, offrandes (les réserves y passent), sacrifices
//    d'esclaves chez les peuples sanguinaires quand ils te croient en colère, fêtes de saison ;
//  - prêtres (`u.priest`), élus (touchés deux fois par ta grâce), prophète (`u.prophet`) ;
//  - guerre sainte contre un royaume que tu foudroies souvent (« maudit »).
// État par royaume dans `k.faith` (objet ordinaire, sauvegardé tout seul), autel du village
// dans `c.altar`, rite en cours dans `c.rite` (passager). Chronique : bus `faith`.

// Nom que chaque peuple te donne, et nom de son culte.
export const GODS = {
  knight: ['le Très-Haut', 'Église du Très-Haut'],
  samurai: ['le Grand Kami', 'Voie du Grand Kami'],
  goblin: ['le Grand Œil', 'Culte du Grand Œil'],
  orc: ['Celui-qui-Gronde', 'Tambours de Celui-qui-Gronde'],
  bear: ["l'Esprit du Ciel", "Cercle de l'Esprit du Ciel"],
  roman: ['Jupiter Céleste', 'Collège des pontifes'],
  ottoman: ['le Seigneur des Cieux', 'Fidèles du Seigneur des Cieux'],
  viking: ['le Père-de-Tout', 'Hof du Père-de-Tout'],
  elf: ["l'Étoile Première", "Chant de l'Étoile Première"],
  dwarf: ["le Forgeron d'en Haut", "Enclume du Forgeron d'en Haut"],
  lizard: ['le Serpent-Soleil', 'Écailles du Serpent-Soleil'],
  egypt: ['Râ-qui-voit-tout', 'Clergé de Râ-qui-voit-tout'],
  mongol: ['Tengri', 'Chamanes de Tengri'],
  undead: ['le Maître des Âmes', 'Ossuaire du Maître des Âmes'],
  demon: ['le Seigneur des Abîmes', 'Pacte du Seigneur des Abîmes'],
  insect: ['la Mère-Ciel', 'Essaim de la Mère-Ciel'],
};
const PRIEST = {
  orc: ['Chaman', 'Chamane'], goblin: ['Chaman', 'Chamane'], bear: ['Chaman', 'Chamane'], mongol: ['Chaman', 'Chamane'],
  samurai: ['Kannushi', 'Miko'], viking: ['Godi', 'Gydja'], demon: ['Prêtre noir', 'Prêtresse noire'],
  undead: ['Nécroprêtre', 'Nécroprêtresse'], roman: ['Pontife', 'Vestale'], insect: ['Oracle', 'Oracle'],
};
export const priestTitle = (u) => (PRIEST[u.type.id] || ['Prêtre', 'Prêtresse'])[u.persona.sex === 'female' ? 1 : 0];

// Ce qu'ils croient que tu aimes (valeur > 0) ou l'inverse (valeur < 0), et les titres qu'ils
// te donnent quand une croyance domine.
export const CREED = {
  war: { pos: 'la guerre', neg: 'la paix', tPos: 'Dieu des batailles', tNeg: 'Dieu de paix' },
  work: { pos: 'le travail', neg: 'le repos', tPos: 'Dieu des moissons', tNeg: 'Dieu du repos' },
  rites: { pos: 'les offrandes', neg: 'les cœurs sincères', tPos: 'Dieu des autels', tNeg: 'Dieu sans temple' },
  blood: { pos: 'les sacrifices', neg: 'la vie', tPos: 'Dieu de sang', tNeg: 'Dieu de la vie' },
  mercy: { pos: 'la clémence', neg: 'la cruauté', tPos: 'Dieu de miséricorde', tNeg: 'Dieu impitoyable' },
  family: { pos: 'les familles', neg: 'les ascètes', tPos: 'Dieu des berceaux', tNeg: 'Dieu des ascètes' },
};
export const CREED_KEYS = Object.keys(CREED);
const BELIEF = 30; // au-delà, c'est une croyance établie (chronique)
// goût du sang par peuple (sacrifices quand ils te croient en colère)
const BLOODY = { orc: 0.5, goblin: 0.4, demon: 0.7, lizard: 0.55, undead: 0.45, egypt: 0.25, insect: 0.3, viking: 0.2, mongol: 0.1 };

// Le nom du dieu dans une phrase : « du Grand Kami », « à la Mère-Ciel », « de Tengri »,
// « Ô Grand Kami », « Le Très-Haut » en début de phrase.
export function godAs(name, how = '') {
  const m = /^(le |la |l')(.*)$/.exec(name), art = m ? m[1] : '', rest = m ? m[2] : name;
  if (how === 'de') return art === 'le ' ? `du ${rest}` : art ? `de ${art}${rest}` : `de ${rest}`;
  if (how === 'à') return art === 'le ' ? `au ${rest}` : art ? `à ${art}${rest}` : `à ${rest}`;
  if (how === 'ô') return `ô ${rest}`;
  if (how === 'Cap') return name[0].toUpperCase() + name.slice(1);
  return name;
}

const STEP = 1;            // passage du système (s)
const PRAYER_TIME = 60;    // une prière attend ta réponse une année de jeu
const RITE_EVERY = [14, 26];
const SILENCE = 180;       // trois ans sans signe : la ferveur s'use
const MAX_SITES = 6;
const HERALD_GAP = 45;     // secondes entre deux annonces de prière

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const isoOf = (w, x, y) => [(x - y) * 16, (x + y) * 8 - w.groundZ(x, y)];

export class Faith {
  constructor(game) {
    this.game = game;
    this.t = 0;
    this.heraldT = -99;
    this.qa = [];
    game.bus.on('realm', (e) => { if (e.kind === 'kingdom' && e.k) this.of(e.k); });
    game.bus.on('newYear', () => this.year());
    game.bus.on('newSeason', (s) => this.season(s));
    game.bus.on('death', (e) => this.onDeath(e));
  }

  emit(kind, data) { this.game.bus.emit('faith', { kind, ...data }); }

  // ---------------------------------------------------------------- état d'un royaume
  of(k) {
    if (!k || k.fallen) return null;
    if (!k.faith) {
      const G = GODS[k.type.id] || GODS.knight;
      k.faith = {
        god: G[0], cult: G[1], title: '',
        devotion: 30, favor: 0, fear: 0,
        creed: { war: 0, work: 0, rites: 0, blood: 0, mercy: 0, family: 0 },
        prayer: null, nextPrayer: this.game.time + rand(25, 60),
        answered: 0, ignored: 0, streak: 0, miracles: 0, offered: 0, sacrifices: 0,
        lastSign: this.game.time, smites: [], cursed: 0, doubt: false,
        prophet: null, sites: [], log: [],
        workK: 1, birthK: 1,
      };
    }
    return k.faith;
  }

  godName(k) { const f = this.of(k); return f ? f.god : 'le dieu'; }

  // une ligne du journal de la foi (onglet Foi)
  note(k, text) {
    const f = k.faith;
    if (!f) return;
    f.log.unshift({ y: this.game.clock.year, text });
    if (f.log.length > 10) f.log.length = 10;
  }

  // apprendre une croyance (rendements décroissants) ; une croyance qui s'établit est racontée
  learn(k, key, n) {
    const f = this.of(k);
    if (!f || !key || !n) return;
    const v = f.creed[key], nv = clamp(v + n * (1 - Math.abs(v) / 120), -100, 100);
    f.creed[key] = nv;
    const was = Math.abs(v) >= BELIEF ? Math.sign(v) : 0, now = Math.abs(nv) >= BELIEF ? Math.sign(nv) : 0;
    if (now && now !== was) {
      const what = now > 0 ? CREED[key].pos : CREED[key].neg;
      this.note(k, `croit désormais que ${f.god} aime ${what}`);
      this.emit('creed', { k, key, what });
    }
  }

  // un signe du dieu : il n'est plus silencieux ; le doute recule
  touched(k, n = 1) {
    const f = this.of(k);
    if (!f) return;
    f.lastSign = this.game.time;
    if (f.doubt && n > 0) {
      f.doubt = false;
      f.devotion = Math.max(f.devotion, 35);
      this.note(k, `retrouve la foi : ${f.god} s'est montré`);
      this.emit('revival', { k });
    }
  }

  // ---------------------------------------------------------------- lecture des gestes
  kOf(u) { return this.game.diplomacy.kOf(u); }

  // ce que faisait quelqu'un quand le dieu l'a touché
  activityOf(u) {
    const T = u.task;
    if (T && T.kind === 'rite') return T.victim ? null : T.rite && T.rite.kind === 'sacrifice' ? 'blood' : 'rites';
    if (u.role === 'slave') return null;
    if (u.role === 'soldier') return u.target || u.raid ? 'war' : null;
    if (u.ageGroup === 'child') return 'family';
    if (T || u.load) return 'work';
    return null;
  }

  // lu juste avant un coup qui peut tuer : son royaume et ce qu'il faisait (un mort n'a plus de foyer)
  mark(o) { o._act = this.activityOf(o); o._fk = this.kOf(o); }

  // regroupe des individus par royaume : Map royaume → { n, list, acts }
  group(list) {
    const by = new Map();
    for (const o of list) {
      if (!o || o.animal) continue;
      const k = o._fk !== undefined ? o._fk : this.kOf(o);
      o._fk = undefined;
      if (!k || k.fallen) { o._act = undefined; continue; }
      let e = by.get(k);
      if (!e) by.set(k, (e = { n: 0, list: [], acts: {} }));
      e.n++;
      e.list.push(o);
      const a = o._act !== undefined ? o._act : this.activityOf(o);
      o._act = undefined;
      if (a) e.acts[a] = (e.acts[a] || 0) + 1;
    }
    return by;
  }

  ownerAt(x, y) {
    const w = this.game.world, tx = Math.floor(x), ty = Math.floor(y);
    if (!w || !w.contains(tx, ty)) return null;
    const c = this.game.kingdoms.byId.get(w.owner[w.idx(tx, ty)]);
    return c && !c.dead && c.kingdom && !c.kingdom.fallen ? c.kingdom : null;
  }

  // la grâce touche quelqu'un : deux fois, c'est un élu
  grace(u, k) {
    if (!u || u.animal || !u.alive) return;
    u.deeds.graces = (u.deeds.graces || 0) + 1;
    if (u.deeds.graces === 2) {
      this.game.nemesis.addRenown(u, 8);
      this.game.nemesis.checkEpithet(u);
      if (k) { this.note(k, `${u.name} est l'élu${u.persona.sex === 'female' ? 'e' : ''} ${godAs(k.faith.god, 'de')}`); this.emit('chosen', { k, u }); }
    }
  }

  // ---- foudre : colère (pour les frappés), signe de faveur (pour leurs ennemis)
  onBolt(x, y, hit) {
    const g = this.game, Y = g.clock.year, by = this.group(hit);
    for (const [k, e] of by) {
      const f = this.of(k);
      if (!f) continue;
      this.touched(k, 0);
      f.favor = clamp(f.favor - 6 - 4 * e.n, -100, 100);
      f.fear = clamp(f.fear + 8 + 4 * e.n, 0, 100);
      if (f.doubt) { f.doubt = false; f.devotion = Math.max(f.devotion, 25); this.note(k, `tremble et retrouve la foi`); this.emit('revival', { k, fear: true }); }
      f.devotion = clamp(f.devotion + 2, 0, 100); // la peur aussi fait prier
      for (const [a, n] of Object.entries(e.acts)) this.learn(k, a, -7 * n);
      const king = e.list.find((o) => o.ruler);
      if (king) {
        f.favor = clamp(f.favor - 15, -100, 100);
        this.note(k, `${godAs(f.god, 'Cap')} a frappé ${k.kingTitle.toLowerCase()} ${king.name}`);
        this.emit('smite_king', { k, u: king, dead: !king.alive });
      } else if (g.time - (f.wrathT || -99) > 20) {
        f.wrathT = g.time;
        this.emit('wrath', { k, at: { x: (x - y) * 16, y: (x + y) * 8 }, n: e.n });
      }
      f.smites.push(Y);
      while (f.smites.length > 8) f.smites.shift();
      // les survivants de la foudre : « le Foudroyé »
      for (const o of e.list) if (o.alive) { o.deeds.smitten = (o.deeds.smitten || 0) + 1; g.nemesis.checkEpithet(o); }
    }
    // prières exaucées : la victoire, la délivrance, le châtiment
    for (const k of g.kingdoms.alive) {
      const f = k.faith, P = f && f.prayer;
      if (!P) continue;
      if (P.kind === 'victory' && by.has(P.target)) this.answer(k);
      else if (P.kind === 'punish' && hit.some((o) => o === P.target)) this.answer(k);
      else if (P.kind === 'band' && hit.some((o) => o.band === P.target)) this.answer(k);
    }
    // témoins : ceux qui sont en guerre contre les frappés y voient un allié dans le ciel
    const near = g.grid.query(x, y, 9, this.qa), seen = new Set();
    for (const o of near) {
      const w = this.kOf(o);
      if (!w || seen.has(w) || by.has(w)) continue;
      seen.add(w);
      for (const k of by.keys()) {
        if (!g.diplomacy.atWar(w, k)) continue;
        const f = this.of(w);
        if (!f) break;
        this.touched(w);
        f.favor = clamp(f.favor + 8, -100, 100);
        f.devotion = clamp(f.devotion + 3, 0, 100);
        this.learn(w, 'war', 5);
        if (g.time - (f.allyT || -99) > 30) { f.allyT = g.time; this.note(w, `voit ${f.god} frapper ${k.name} à ses côtés`); this.emit('ally', { k: w, foe: k }); }
        break;
      }
    }
    // la foudre sur un territoire vide : un présage
    if (!by.size) {
      const k = this.ownerAt(x, y), f = k && this.of(k);
      if (f) {
        this.touched(k, 0);
        f.fear = clamp(f.fear + 4, 0, 100);
        f.favor = clamp(f.favor - 2, -100, 100);
        if (g.time - (f.omenT || -99) > 30) { f.omenT = g.time; this.emit('omen', { k, at: { x: (x - y) * 16, y: (x + y) * 8 } }); }
      }
    }
  }

  // ---- soin : miséricorde
  onHeal(x, y, healed) {
    const by = this.group(healed);
    for (const [k, e] of by) {
      const f = this.of(k);
      if (!f) continue;
      this.touched(k);
      f.favor = clamp(f.favor + Math.min(12, 2 * e.n), -100, 100);
      f.devotion = clamp(f.devotion + Math.min(6, 1.5 * e.n), 0, 100);
      this.learn(k, 'mercy', Math.min(12, 3 * e.n));
      if (e.acts.family) this.learn(k, 'family', 3 * e.acts.family);
      for (const o of e.list) this.grace(o, k);
      const P = f.prayer;
      if (P && (P.kind === 'heal' && e.list.includes(P.target))) this.answer(k);
    }
    this.signAt(x, y, by);
  }

  // ---- fureur : la guerre
  onFury(x, y, units) {
    const by = this.group(units);
    for (const [k, e] of by) {
      const f = this.of(k);
      if (!f) continue;
      this.touched(k);
      f.favor = clamp(f.favor + Math.min(10, 2 * e.n), -100, 100);
      this.learn(k, 'war', Math.min(14, 3 * e.n));
      const P = f.prayer;
      if (P && ((P.kind === 'victory' && e.list.filter((o) => o.role === 'soldier').length >= 2) || (P.kind === 'champion' && e.list.includes(P.target)))) this.answer(k);
    }
    this.signAt(x, y, by);
  }

  // ---- élévation : la gloire
  onRaise(x, y, units) {
    const by = this.group(units);
    for (const [k, e] of by) {
      const f = this.of(k);
      if (!f) continue;
      this.touched(k);
      f.favor = clamp(f.favor + Math.min(10, 3 * e.n), -100, 100);
      f.devotion = clamp(f.devotion + 2, 0, 100);
      this.learn(k, 'war', Math.min(9, 2 * e.n));
      for (const o of e.list) this.grace(o, k);
      const P = f.prayer;
      if (P && P.kind === 'champion' && e.list.includes(P.target)) this.answer(k);
    }
    this.signAt(x, y, by);
  }

  // ---- bénédiction (rayon de grâce) : ce que faisaient les bénis plaît au dieu
  onGrace(x, y, units) {
    const by = this.group(units);
    for (const [k, e] of by) {
      const f = this.of(k);
      if (!f) continue;
      this.touched(k);
      f.favor = clamp(f.favor + Math.min(20, 4 * e.n), -100, 100);
      f.devotion = clamp(f.devotion + Math.min(8, 2 * e.n), 0, 100);
      for (const [a, n] of Object.entries(e.acts)) this.learn(k, a, Math.min(16, 6 * n));
      for (const o of e.list) this.grace(o, k);
      const P = f.prayer;
      if (!P) continue;
      if (P.kind === 'champion' && e.list.includes(P.target)) this.answer(k);
      else if (P.kind === 'heal' && e.list.includes(P.target)) this.answer(k);
      else if (e.list.includes(P.by) && !P.heard) {
        // le dieu a entendu celui qui prie : on lui laisse le temps d'agir
        P.heard = true;
        P.until += 40;
        this.game.effects.text(P.by.sx, P.by.sy - 40, 'Il nous entend !', '#ffe07a', true);
        this.note(k, `sent que ${f.god} entend sa prière`);
      }
    }
    this.signAt(x, y, by);
  }

  // ---- plantes : la terre qui donne
  onPlant(x, y) {
    const k = this.ownerAt(x, y), f = k && this.of(k);
    if (!f) return;
    const g = this.game;
    if (g.time - (f.plantT || -99) > 1) { f.plantT = g.time; this.learn(k, 'work', 1); this.touched(k); }
    const P = f.prayer;
    if (P && P.kind === 'harvest' && (P.got = (P.got || 0) + 1) >= 3) this.answer(k);
  }

  // un pouvoir bienveillant sur le territoire (ou sur les siens) répond à « montre-toi »
  signAt(x, y, by) {
    const k = this.ownerAt(x, y), f = k && k.faith;
    if (f && f.prayer && f.prayer.kind === 'sign') this.answer(k);
    for (const kk of by.keys()) if (kk.faith && kk.faith.prayer && kk.faith.prayer.kind === 'sign') this.answer(kk);
  }

  onDeath({ victim }) {
    if (!victim || !victim.prophet) return;
    const k = this.kOf(victim) || (victim.home && victim.home.kingdom);
    if (k && k.faith && k.faith.prophet === victim) { k.faith.prophet = null; this.note(k, `pleure son prophète ${victim.name}`); this.emit('prophet_dead', { k, u: victim }); }
  }

  // ---------------------------------------------------------------- prières
  // Ce qu'un royaume demande, d'après ce qu'il vit.
  wish(k) {
    const g = this.game, f = k.faith, out = [];
    const king = k.king && k.king.alive ? k.king : null;
    if (king && (king.hp < king.maxHp * 0.75 || king.ageGroup === 'elder'))
      out.push([4, { kind: 'heal', target: king, text: `Guéris notre ${k.kingTitle.toLowerCase()} ${king.name} !`, hint: `Soin divin sur ${king.name}` }]);
    for (const r of g.diplomacy.relationsOf(k)) if (r.state === 'war' && !r.other.fallen)
      out.push([3, { kind: 'victory', target: r.other, text: `Donne-nous la victoire sur ${r.other.name} !`, hint: `Foudre sur ${r.other.name}, ou fureur sur nos guerriers` }]);
    for (const b of g.bands.list) {
      if (b.hire || !b.members.length || b.kind !== 'brigand') continue;
      if ((b.target && b.target.kingdom === k) || (b.foes && b.foes.has && b.foes.has(k)))
        out.push([3, { kind: 'band', target: b, text: `Délivre-nous de ${b.name} !`, hint: `Foudre sur ${b.name}` }]);
    }
    const champ = k.captains.find((c) => c.alive && c.level < 8);
    if (champ) out.push([1.5, { kind: 'champion', target: champ, text: `Bénis notre champion ${champ.name} !`, hint: `Fureur, élévation ou bénédiction sur ${champ.name}` }]);
    // un ennemi juré du souverain, un régicide, un traître
    const villain = king && king.nemesis && king.nemesis.alive && !king.nemesis.aboard ? king.nemesis : null;
    if (villain) out.push([2, { kind: 'punish', target: villain, text: `Châtie ${villain.name}, l'ennemi de notre ${k.kingTitle.toLowerCase()} !`, hint: `Foudre sur ${villain.name}` }]);
    const cap = k.capital && !k.capital.dead ? k.capital : k.settlements[0];
    if (cap && (cap.stock.food || 0) < cap.population * 0.6)
      out.push([2.5, { kind: 'harvest', text: 'Fais pousser nos récoltes !', hint: 'Plante des baies ou des arbres sur leurs terres (3 fois)' }]);
    if (f.devotion > 35 || !out.length) out.push([1, { kind: 'sign', text: `Montre-toi à nous, ${godAs(f.god, 'ô')} !`, hint: 'Un pouvoir bienveillant sur leurs terres' }]);
    let sum = 0;
    for (const [w] of out) sum += w;
    let r = Math.random() * sum;
    for (const [w, p] of out) if ((r -= w) <= 0) return p;
    return out[out.length - 1][1];
  }

  // qui porte la prière : le prêtre de la capitale, sinon le souverain, sinon un chef
  priestOf(k) {
    for (const c of [k.capital, ...k.settlements]) if (c && !c.dead && c.priest && c.priest.alive && c.priest.home === c) return c.priest;
    if (k.king && k.king.alive) return k.king;
    for (const c of k.settlements) if (c.chief && c.chief.alive) return c.chief;
    return null;
  }

  pray(k) {
    const g = this.game, f = k.faith, by = this.priestOf(k);
    if (!by) return;
    const p = this.wish(k);
    p.by = by;
    p.c = by.home || k.capital;
    p.t0 = g.time;
    p.until = g.time + PRAYER_TIME * laws.patience;
    p.got = 0;
    p.heard = false;
    f.prayer = p;
    g.effects.text(by.sx, by.sy - 42, 'Ô dieu, écoute-nous !', '#ffe07a');
    const herald = g.time - this.heraldT > HERALD_GAP;
    if (herald) this.heraldT = g.time;
    this.emit('prayer', { k, p, u: by, herald });
  }

  answer(k) {
    const g = this.game, f = k.faith, P = f && f.prayer;
    if (!P) return;
    f.prayer = null;
    f.nextPrayer = g.time + rand(35, 80) / laws.prayers;
    f.answered++;
    f.miracles++;
    f.streak = 0;
    f.devotion = clamp(f.devotion + 12, 0, 100);
    f.favor = clamp(f.favor + 15, -100, 100);
    this.touched(k);
    const learnt = { victory: ['war', 10], heal: ['mercy', 7], harvest: ['work', 8], champion: ['war', 6], punish: ['mercy', -4], band: ['war', 3], sign: ['rites', 6] }[P.kind];
    if (learnt) this.learn(k, learnt[0], learnt[1]);
    // un vieux souverain guéri par le dieu : des années de plus
    if (P.kind === 'heal' && P.target && P.target.alive && P.target.ageGroup === 'elder') {
      P.target.lifespan = Math.max(P.target.lifespan, P.target.age) + 6;
      g.effects.text(P.target.sx, P.target.sy - 54, 'Des années de plus !', '#9dffa8', true);
    }
    const by = P.by && P.by.alive ? P.by : null;
    const at = by || (k.capital && !k.capital.dead ? k.capital : null);
    if (by) {
      g.effects.ring(by.sx, by.sy, 50, '#ffe07a', 0.9);
      g.effects.sparkle(by.sx, by.sy, ['#ffe07a', '#fff6d8', '#ffffff'], 20);
      g.effects.text(by.sx, by.sy - 46, 'Miracle !', '#ffe07a', true);
      g.nemesis.addRenown(by, 4);
    }
    this.note(k, `voit sa prière exaucée : « ${P.text} »`);
    this.emit('answered', { k, p: P, u: by });
    // là où le dieu a répondu, on élève un sanctuaire
    const spot = by || (P.target && P.target.x != null ? P.target : null);
    if (spot && f.devotion > 30) this.holySite(k, spot.x, spot.y, P.text);
  }

  ignore(k) {
    const f = k.faith, P = f.prayer;
    f.prayer = null;
    f.nextPrayer = this.game.time + rand(40, 90) / laws.prayers;
    f.ignored++;
    f.streak++;
    f.devotion = clamp(f.devotion - 3, 0, 100);
    f.favor = clamp(f.favor - 3, -100, 100);
    this.note(k, `n'a pas été entendu : « ${P.text} »`);
    this.emit('ignored', { k, p: P });
    if (f.streak >= 4 && f.devotion < 15 && !f.doubt && laws.doubt) {
      f.doubt = true;
      this.note(k, `doute ${godAs(f.god, 'de')}`);
      this.emit('doubt', { k });
    }
  }

  // ---------------------------------------------------------------- lieux saints
  freeTileNear(x, y, R, k) {
    const w = this.game.world;
    for (let r = 0; r <= R; r++) {
      for (let i = 0; i < Math.max(1, r * 8); i++) {
        const a = (i / Math.max(1, r * 8)) * Math.PI * 2 + r, tx = Math.floor(x + Math.cos(a) * r), ty = Math.floor(y + Math.sin(a) * r);
        if (tx < 2 || ty < 2 || tx >= w.w - 2 || ty >= w.h - 2) continue;
        const i2 = w.idx(tx, ty);
        if (w.objs[i2] || w.reserved.has(i2) || !TILES[w.tiles[i2]].walk || !w.walkable(tx + 0.5, ty + 0.5)) continue;
        if (k) { const c = this.game.kingdoms.byId.get(w.owner[i2]); if (c && c.kingdom && c.kingdom !== k) continue; }
        // on ne bouche pas un passage : au moins trois voisines praticables
        let open = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.walkable(tx + dx + 0.5, ty + dy + 0.5)) open++;
        if (open < 3) continue;
        // pas collé à un bâtiment ou à un feu
        let crowd = false;
        for (let dy = -1; dy <= 1 && !crowd; dy++) for (let dx = -1; dx <= 1; dx++) {
          const o = OBJECTS[w.obj(tx + dx, ty + dy)];
          if (o && (o.building || o.fire || o.holy)) { crowd = true; break; }
        }
        if (crowd) continue;
        return { tx, ty };
      }
    }
    return null;
  }

  holySite(k, x, y, why) {
    const f = k.faith, g = this.game;
    if (f.sites.length >= MAX_SITES) return;
    if (f.sites.some((s) => Math.hypot(s.tx - x, s.ty - y) < 6)) return;
    const p = this.freeTileNear(x, y, 3, null);
    if (!p) return;
    g.world.setObj(p.tx, p.ty, OBJ.shrine);
    f.sites.push({ tx: p.tx, ty: p.ty, y: g.clock.year, why });
    const [sx, sy] = isoOf(g.world, p.tx + 0.5, p.ty + 0.5);
    g.effects.ring(sx, sy, 30, '#ffe07a', 0.8);
    g.effects.dust(sx, sy, 8);
    this.note(k, 'élève un sanctuaire là où son dieu a répondu');
    this.emit('shrine', { k, at: { x: sx, y: sy } });
  }

  // un autel par village (de la pierre, et assez de foi)
  buildAltar(c) {
    const g = this.game, k = c.kingdom, f = k && k.faith;
    if (!f || c.altar || !c.isVillage || f.devotion < 15 || f.doubt) return;
    if ((c.stock.stone || 0) < 4) return;
    const p = this.freeTileNear(c.x + rand(-1, 1), c.y + rand(-1, 1), 4, k);
    if (!p || Math.hypot(p.tx - c.tx, p.ty - c.ty) < 1.5) return;
    c.stock.stone -= 4;
    g.world.setObj(p.tx, p.ty, OBJ.altar);
    c.altar = { tx: p.tx, ty: p.ty };
    const [sx, sy] = isoOf(g.world, p.tx + 0.5, p.ty + 0.5);
    g.effects.dust(sx, sy, 10);
    g.effects.sparkle(sx, sy, ['#ffe07a', '#ffb347'], 10);
    this.ordain(c);
    this.note(k, `${c.place} dresse un autel ${godAs(f.god, 'à')}`);
    this.emit('altar', { k, c });
  }

  // l'autel existe-t-il encore ? (repeint, effacé, village en ruine)
  altarOf(c) {
    const a = c.altar;
    if (!a) return null;
    if (this.game.world.obj(a.tx, a.ty) !== OBJ.altar) { c.altar = null; return null; }
    return a;
  }

  // un prêtre pour le village : un adulte libre, plutôt calme ou prudent, plutôt âgé
  ordain(c) {
    if (c.priest && c.priest.alive && c.priest.home === c) return c.priest;
    let best = null, bs = -1;
    for (const m of c.members) {
      if (!m.alive || m.role !== 'civilian' || m.ageGroup === 'child' || m.slave || m.ruler || m.mission || m.band) continue;
      const s = (m.priest ? 50 : 0) + (m.persona.temper === 'calm' || m.persona.temper === 'careful' ? 3 : 0) + m.age * 0.1 + Math.random() * 2 + (m.job === 'merchant' ? -10 : 0);
      if (s > bs) { bs = s; best = m; }
    }
    if (c.priest && c.priest !== best && c.priest.alive) c.priest.priest = false;
    c.priest = best;
    if (best && !best.priest) { best.priest = true; this.emit('priest', { k: c.kingdom, u: best, c }); }
    return best;
  }

  // ---------------------------------------------------------------- rites
  // Une tâche de rite pour un villageois (systems/Work.js, findTask).
  riteTask(u, r) {
    if (!r || r.left <= 0) return null;
    r.left--;
    const i = r.n - r.left, a = (i / Math.max(3, r.n)) * Math.PI * 2 + r.phase;
    const rad = r.kind === 'feast' ? 1.6 : 1.15;
    let x = r.x + Math.cos(a) * rad, y = r.y + Math.sin(a) * rad;
    if (!this.game.world.walkable(x, y)) { x = r.x + 0.9; y = r.y + 0.9; }
    return { kind: 'rite', rite: r, x, y, near: 0.5, anim: 'cheer', time: r.kind === 'feast' ? 5 : 3.5, face: [r.x - x, r.y - y] };
  }

  // fin d'une prière, d'une offrande, d'un sacrifice
  riteDone(u, T) {
    const g = this.game, r = T.rite, c = u.home, k = c && c.kingdom, f = k && k.faith;
    if (!f) return;
    r.done++;
    if (T.victim) { this.sacrifice(u, r, c); return; }
    const [ax, ay] = isoOf(g.world, r.x, r.y);
    if (r.kind === 'offering' && !r.paid) {
      r.paid = true;
      const S = c.stock;
      let what = null;
      if ((S.gold || 0) >= 2) { S.gold -= 2; what = 'gold'; }
      else if ((S.food || 0) >= 6) { S.food -= 4; what = 'food'; }
      else if ((S.wool || 0) >= 3) { S.wool -= 3; what = 'wool'; }
      if (what) {
        f.offered++;
        f.favor = clamp(f.favor + (f.creed.rites > -20 ? 5 : 1), -100, 100);
        f.devotion = clamp(f.devotion + 1.5, 0, 100);
        g.effects.smoke(ax, ay - 8);
        g.effects.sparkle(ax, ay - 6, what === 'gold' ? ['#ffe07a', '#e0b23a', '#fff6d8'] : ['#ffb347', '#ffe07a'], 12);
        g.effects.text(ax, ay - 34, what === 'gold' ? 'Offrande d\'or' : 'Offrande', '#ffe07a');
        if (f.offered === 1 || what === 'gold' && Math.random() < 0.3) this.emit('offering', { k, c, what });
      }
    } else {
      f.devotion = clamp(f.devotion + (r.kind === 'feast' ? 0.5 : 0.4), 0, 100);
      if (Math.random() < 0.35) g.effects.sparkle(u.sx, u.sy - 8, ['#ffe07a', '#fff6d8'], 4);
    }
  }

  // un esclave mené à l'autel
  sacrifice(v, r, c) {
    const g = this.game, k = c.kingdom, f = k.faith;
    if (!v.alive) return;
    f.sacrifices++;
    f.favor = clamp(f.favor + (f.creed.blood >= 0 ? 14 : 4), -100, 100);
    f.fear = clamp(f.fear - 10, 0, 100);
    const [ax, ay] = isoOf(g.world, r.x, r.y);
    g.effects.blood(v.sx, v.sy - 6, 0, 1, 14);
    g.effects.ember(ax, ay - 10, '#d02030');
    g.effects.text(v.sx, v.sy - 40, `Pour ${f.god} !`, '#ec5a5e', true);
    this.note(k, `sacrifie ${v.name} pour apaiser ${f.god}`);
    this.emit('sacrifice', { k, c, u: v });
    g.combat.kill(v, null, { noKO: true });
  }

  // un village lance un rite (quelques villageois viennent à l'autel)
  startRite(c, f) {
    const g = this.game, alt = this.altarOf(c), k = c.kingdom;
    if (g.clock.isNight) return;
    const at = alt ? { x: alt.tx + 0.5, y: alt.ty + 0.5 } : { x: c.x, y: c.y };
    // pèlerinage : parfois au sanctuaire le plus proche
    let x = at.x, y = at.y;
    const site = f.sites.find((s) => Math.hypot(s.tx - c.x, s.ty - c.y) < 14);
    let kind = 'pray';
    const angry = f.favor < -20, bloodK = (BLOODY[c.type.id] || 0) + (k.king && k.king.persona.temper === 'cruel' ? 0.3 : 0) + f.creed.blood / 100;
    const S = c.stock, rich = (S.gold || 0) >= 2 || (S.food || 0) >= 6 || (S.wool || 0) >= 3;
    if (laws.sacrifice && alt && angry && bloodK > 0.25 && f.creed.blood > -BELIEF && Math.random() < bloodK) kind = 'sacrifice';
    else if (alt && rich && (angry || f.creed.rites > 10 || Math.random() < 0.3 + Math.max(0, f.creed.rites) / 150) && f.creed.rites > -BELIEF) kind = 'offering';
    else if (site && Math.random() < 0.35) { x = site.tx + 0.5; y = site.ty + 0.5; }
    const r = { kind, n: kind === 'sacrifice' ? 2 : kind === 'offering' ? 2 : 2 + Math.min(3, Math.floor(c.population / 8)), left: 0, done: 0, x, y, until: g.time + 22, phase: rand(0, 6.28), paid: false };
    r.left = r.n;
    if (kind === 'sacrifice') {
      // une victime : un esclave du village
      let v = null;
      for (const m of c.members) if (m.alive && m.slave && m.role === 'slave' && m.ageGroup === 'adult' && !m.aboard && Math.hypot(m.x - c.x, m.y - c.y) < 14) { v = m; break; }
      if (!v) { r.kind = 'offering'; }
      else {
        g.work.release(v);
        v.task = { kind: 'rite', rite: r, victim: true, x: x + 0.1, y: y + 0.9, near: 0.5, anim: 'hurt', time: 1.6, face: [0, -1] };
      }
    }
    c.rite = r;
    if (c.priest && c.priest.alive && c.priest.home === c && !c.priest.task && c.priest.ageGroup !== 'child') c.priest.task = this.riteTask(c.priest, r);
  }

  // ---------------------------------------------------------------- saisons et années
  season(s) {
    const g = this.game;
    for (const k of g.kingdoms.alive) {
      const f = k.faith;
      if (!f || !laws.faith || !laws.rites || f.doubt || f.devotion < 45) continue;
      for (const c of k.settlements) {
        if (c.dead || !this.altarOf(c) || c.population < 5) continue;
        const a = c.altar, r = { kind: 'feast', n: Math.min(8, c.population), left: 0, done: 0, x: a.tx + 0.5, y: a.ty + 0.5, until: g.time + 20, phase: rand(0, 6.28) };
        r.left = r.n;
        c.rite = r;
        if (c === k.capital) this.emit('feast', { k, c, season: s });
      }
    }
  }

  year() {
    const g = this.game, Y = g.clock.year;
    for (const k of g.kingdoms.alive) {
      const f = this.of(k);
      if (!f) continue;
      // le temps : la faveur et la crainte s'apaisent, les croyances s'émoussent un peu
      f.favor *= 0.85;
      f.fear *= 0.8;
      for (const key of CREED_KEYS) f.creed[key] *= 0.97;
      // autels, prêtres, prophète, silence du dieu
      let altars = 0;
      for (const c of k.settlements) if (!c.dead && this.altarOf(c)) { altars++; this.ordain(c); }
      f.devotion += Math.min(4, altars) * 0.8 + (f.prophet && f.prophet.alive ? 2 : 0) + f.sites.length * 0.3;
      if (g.time - f.lastSign > SILENCE) f.devotion -= 3;
      if (f.favor > 30) f.devotion += 1.5;
      f.devotion = clamp(f.devotion, 0, 100);
      if (!f.doubt && f.devotion < 8 && laws.doubt) { f.doubt = true; this.note(k, `doute ${godAs(f.god, 'de')}`); this.emit('doubt', { k }); }
      else if (f.doubt && (f.devotion > 25 || !laws.doubt)) { f.doubt = false; this.emit('revival', { k }); }
      // le titre qu'ils te donnent : la croyance la plus forte
      let top = null, tv = BELIEF;
      for (const key of CREED_KEYS) if (Math.abs(f.creed[key]) >= tv) { tv = Math.abs(f.creed[key]); top = key; }
      f.title = f.fear > 55 ? 'Dieu terrible' : top ? (f.creed[top] > 0 ? CREED[top].tPos : CREED[top].tNeg) : '';
      // maudits : le peuple accuse son souverain
      if (f.favor < -45 && k.king && k.king.alive && !f.doubt && Math.random() < 0.5) {
        this.note(k, `accuse ${k.king.name} d'avoir offensé ${f.god}`);
        this.emit('blamed', { k, u: k.king });
        g.nemesis.addRenown(k.king, -6);
        const plotters = k.captains.filter((c) => c.alive && c !== k.king && !c.aboard && (c.persona.temper === 'cruel' || c.persona.temper === 'berserk' || c.persona.temper === 'brave'));
        if (plotters.length && Math.random() < 0.3) g.diplomacy.assassinate(pick(plotters), k.king, k);
      }
      // un prophète se lève parmi les élus
      if ((!f.prophet || !f.prophet.alive) && f.devotion >= 35) this.raiseProphet(k);
      // effets du moment (lus par le travail et les naissances)
      this.refresh(k);
    }
    if (laws.holyWar && laws.war) this.holyWars(Y);
  }

  refresh(k) {
    const f = k.faith, dev = f.devotion / 100, blessed = f.favor > 35 ? 0.08 : f.favor < -45 ? -0.08 : 0;
    f.workK = Math.max(0.8, 1 + 0.3 * Math.max(0, f.creed.work) / 100 * dev + blessed - (f.creed.work < -BELIEF ? 0.1 : 0));
    f.birthK = Math.max(0.6, 1 + 0.5 * Math.max(0, f.creed.family) / 100 * dev + blessed);
  }

  raiseProphet(k) {
    const f = k.faith;
    let best = null;
    for (const m of k.members()) if (m.alive && (m.deeds.graces || 0) >= 2 && m.ageGroup !== 'child' && !m.band && (!best || m.deeds.graces > best.deeds.graces)) best = m;
    if (!best) return;
    f.prophet = best;
    best.prophet = true;
    this.game.nemesis.addRenown(best, 10);
    this.game.nemesis.checkEpithet(best);
    this.note(k, `${best.name} se dit ${best.persona.sex === 'female' ? 'prophétesse' : 'prophète'} ${godAs(f.god, 'de')}`);
    this.emit('prophet', { k, u: best });
  }

  // un royaume souvent foudroyé est « maudit » : les dévots partent en guerre sainte
  holyWars(Y) {
    const g = this.game, D = g.diplomacy;
    for (const k of g.kingdoms.alive) {
      const f = k.faith;
      if (!f) continue;
      const recent = f.smites.filter((y) => Y - y <= 3).length;
      if (recent < 3) continue;
      if (f.cursed !== Y - 1 && f.cursed !== Y) this.emit('cursed', { k });
      f.cursed = Y;
      for (const w of g.kingdoms.alive) {
        const fw = w.faith;
        if (w === k || !fw || fw.doubt || fw.devotion < 45 || fw.creed.war < -BELIEF) continue;
        if (!g.contacts.linked(w, k)) continue;
        const r = D.rel(w, k);
        if (r.state !== 'peace' || Y < (r.truce || 0)) continue;
        if (Math.random() > 0.2 + fw.devotion / 250) continue;
        D.declare(w, k, r);
        r.holy = true;
        fw.favor = clamp(fw.favor + 5, -100, 100);
        this.note(w, `part en guerre sainte contre ${k.name}, maudit ${godAs(fw.god, 'de')}`);
        this.emit('holywar', { k: w, foe: k });
        break; // une croisade par an et par maudit
      }
    }
  }

  // ---------------------------------------------------------------- effets lus ailleurs
  // goût de la guerre (Diplomacy) : un dieu guerrier pousse à la guerre, un dieu de paix l'éloigne
  warLean(k) { const f = k && k.faith; return f && !f.doubt ? (f.creed.war / 100) * (f.devotion / 100) * 0.3 : 0; }
  // envie d'achever un vaincu (Nemesis) : moins chez ceux qui croient en un dieu clément
  mercyLean(u) { const f = u.home && u.home.kingdom && u.home.kingdom.faith; return f && !f.doubt ? (f.creed.mercy / 100) * (f.devotion / 100) * 0.4 : 0; }

  // ---------------------------------------------------------------- pas du système
  update(dt) {
    if ((this.t += dt) < STEP) return;
    this.t = 0;
    const g = this.game, now = g.time;
    // loi du monde « Religion : non » : ni prières, ni rites (tes gestes restent lus)
    if (!laws.faith) {
      for (const k of g.kingdoms.alive) if (k.faith) { k.faith.prayer = null; for (const c of k.settlements) c.rite = null; }
      return;
    }
    for (const k of g.kingdoms.alive) {
      const f = this.of(k);
      if (!f) continue;
      if (f.workK === undefined) this.refresh(k);
      // prière en cours : sa cible a disparu, ou le temps est passé
      const P = f.prayer;
      if (P) {
        if (P.kind === 'victory' && P.target.fallen) this.answer(k); // l'ennemi n'est plus : merci !
        else if (this.gone(P, k)) { f.prayer = null; f.nextPrayer = now + rand(20, 40); }
        else if (now > P.until) this.ignore(k);
      } else if (now > f.nextPrayer && !f.doubt) {
        f.nextPrayer = now + rand(30, 70) / laws.prayers;
        if (Math.random() < 0.35 + f.devotion / 100 + Math.max(0, -f.favor) / 200) this.pray(k);
      } else if (f.doubt && now > f.nextPrayer) f.nextPrayer = now + 60;
      // villages : autels, rites
      for (const c of k.settlements) {
        if (c.dead) continue;
        if (c.rite && (now > c.rite.until || c.rite.done >= c.rite.n)) c.rite = null;
        if (!c.altar && Math.random() < 0.05) this.buildAltar(c);
        if (f.doubt) continue;
        if (c._riteT === undefined || c._riteT === null) c._riteT = now + rand(4, 20);
        if (!c.rite && now > c._riteT) {
          c._riteT = now + rand(...RITE_EVERY) * (1.4 - f.devotion / 140) / Math.max(0.05, laws.rites);
          if (c.population >= 3 && laws.rites > 0) this.startRite(c, f);
        }
      }
      // le prophète prêche
      const pr = f.prophet;
      if (pr && pr.alive && !pr.aboard && Math.random() < 0.06) {
        let top = null, tv = 15;
        for (const key of CREED_KEYS) if (Math.abs(f.creed[key]) >= tv) { tv = Math.abs(f.creed[key]); top = key; }
        const what = top ? (f.creed[top] > 0 ? CREED[top].pos : CREED[top].neg) : 'notre foi';
        g.effects.text(pr.sx, pr.sy - 42, `${godAs(f.god, 'Cap')} aime ${what} !`, '#fff6d8');
        f.devotion = clamp(f.devotion + 0.3, 0, 100);
      }
    }
  }

  // ---------------------------------------------------------------- dessin
  // Bulle de prière au-dessus de celui qui prie (tampon de la scène, pixels de jeu).
  drawBubbles(b, t) {
    const g = this.game;
    if (!this.bubble) this.bubble = makeBubble();
    for (const k of g.kingdoms.list) {
      const P = k.faith && k.faith.prayer, u = P && P.by;
      if (!u || !u.alive || u.aboard || u.sx == null) continue;
      const y = Math.round(u.sy - u.z - 44 + Math.sin(t * 3 + u.id) * 1.5), x = Math.round(u.sx) - 5;
      b.drawImage(this.bubble, x, y);
    }
  }

  // la prière n'a plus d'objet (cible morte, bande dispersée, paix signée)
  gone(P, k) {
    const T = P.target, g = this.game;
    if (P.by && !P.by.alive) return true;
    if (!T) return false;
    if (P.kind === 'victory') return !g.diplomacy.atWar(k, T);
    if (P.kind === 'band') return !g.bands.list.includes(T) || !T.members.length;
    return !T.alive;
  }

  // prières en attente (panneau de la foi, HUD)
  prayers() {
    const out = [];
    for (const k of this.game.kingdoms.alive) if (k.faith && k.faith.prayer) out.push({ k, p: k.faith.prayer });
    return out.sort((a, b) => a.p.until - b.p.until);
  }

  // fidèles : les habitants des royaumes qui croient (pondérés par leur ferveur)
  worshippers() {
    let n = 0;
    for (const k of this.game.kingdoms.alive) if (k.faith && !k.faith.doubt) n += Math.round(k.population * k.faith.devotion / 100);
    return n;
  }
}

// Petite bulle dorée avec des mains jointes (dessinée une fois).
function makeBubble() {
  // . vide, o contour, c fond crème, h mains (or sombre)
  const rows = [
    '..ooooooo..',
    '.occcccccco',
    'occcchcccco',
    'occchchccco',
    'occchchccco',
    'occhhchhcco',
    'ochhhchhhco',
    '.occcccccco',
    '..ooocooo..',
    '.....o.....',
  ];
  const col = { o: '#6b4a10', c: '#fff6d8', h: '#b0851e' };
  const c = document.createElement('canvas');
  c.width = 11; c.height = 10;
  const x = c.getContext('2d');
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (col[ch]) { x.fillStyle = col[ch]; x.fillRect(i, j, 1, 1); } }));
  return c;
}
