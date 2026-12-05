import { pick, rand } from '../core/rng.js';
import { rollJob, ELDER_AT } from '../entities/jobs.js';

// Relations, amour et familles.
//  - Chacun garde une opinion (-100 à 100) des gens qu'il côtoie (`u.bonds`, Map individu →
//    opinion, bornée aux plus marquants). Elle monte à force de vivre, travailler et dormir
//    près des autres, plus vite entre tempéraments qui s'accordent ; elle chute avec les
//    trahisons. Amis au-delà de 60, rivaux en dessous de -40.
//  - L'amour : deux adultes libres de sexe opposé qui s'apprécient se marient (`u.spouse`).
//    La femme suit son mari dans son village ; un mariage entre deux royaumes les rapproche.
//  - Les enfants naissent surtout des couples mariés (Population) et héritent du tempérament,
//    des traits et de la carrure de leurs parents.
//  - Les liaisons : un marié peut tomber amoureux ailleurs (`u.lover`) ; l'enfant qui en naît a
//    un vrai père caché (`trueFather`). Découverte : jalousie (l'amant devient l'ennemi juré),
//    pardon ou séparation ; l'enfant, reconnu bâtard (`bastard`), perd ses droits au trône.
//  - Le deuil : veuf ou veuve pleure un an avant de pouvoir aimer de nouveau ; les proches
//    d'une victime jurent parfois de la venger (ennemi juré), un villageois peut même prendre
//    les armes ; un soldat défend sa famille en danger (AISystem) ; au trône, les frères se
//    disputent l'héritage (duel).
//  - Les amours impossibles :
//    · l'amour sans retour (`u.longing`) : il refuse tous les autres ; le chagrin (`u.grief`)
//      monte, puis il passe à autre chose, devient jaloux, part à la guerre pour oublier…
//      ou meurt de chagrin ;
//    · l'amour de jeunesse (`u.sweetheart`) : deux enfants inséparables s'épousent souvent ;
//      si l'un tombe, l'autre lui reste parfois fidèle toute sa vie ;
//    · la fidélité par-delà la mort (`u.faithfulTo`) : un veuf qui ne se remarie jamais, un
//      vieux conjoint qui s'éteint de chagrin peu après l'autre (`u.pineT`) ;
//    · l'amour interdit (`u.forbidden`) : entre royaumes ennemis, peuples différents, maître et
//      esclave. Les amants ne se frappent pas ; ils s'enfuient fonder leur propre village
//      (`runTo.elope`), sont pris (exécution ou séparation), ou le maître affranchit l'esclave.
// Chaque individu n'est examiné qu'une fois toutes les 2 s, par tranches (grille spatiale).
const SLICES = 8;            // un huitième des individus par passage
const STEP = 0.25;           // secondes entre deux passages (→ chacun toutes les 2 s)
const MAX_BONDS = 10;        // opinions gardées par individu
const MOURNING = 60;         // un an de deuil (secondes de jeu)
export const FRIEND = 60, RIVAL = -40, LOVE = 35;

// Accord entre tempéraments (symétrique) : -2 (insupportables) à +2 (âmes sœurs).
const COMPAT = {
  brave:   { brave: 2, coward: -1, berserk: 1, calm: 1, careful: 0, cruel: -1 },
  coward:  { coward: 1, berserk: -2, calm: 1, careful: 2, cruel: -2 },
  berserk: { berserk: 1, calm: -1, careful: -1, cruel: 1 },
  calm:    { calm: 2, careful: 1, cruel: -2 },
  careful: { careful: 1, cruel: -1 },
  cruel:   { cruel: 0 },
};
export function compat(a, b) {
  const x = a.persona.temper, y = b.persona.temper;
  return (COMPAT[x] && COMPAT[x][y]) ?? (COMPAT[y] && COMPAT[y][x]) ?? 0;
}

// Envie de venger un proche selon le lien et le tempérament.
const AVENGE_LINK = { spouse: 0.85, child: 0.9, parent: 0.65, sibling: 0.5, friend: 0.2 };
const AVENGE_TEMPER = { berserk: 1.2, brave: 1, cruel: 1, calm: 0.7, careful: 0.55, coward: 0.3 };
// Réaction à une trahison : jalousie (vengeance), pardon ou séparation.
const JEALOUS = { berserk: 0.8, cruel: 0.7, brave: 0.45, careful: 0.15, calm: 0.1, coward: 0.05 };
const FORGIVE = { calm: 0.5, careful: 0.35, brave: 0.25, coward: 0.4, cruel: 0.05, berserk: 0.1 };

const free = (u) => u.alive && !u.remove && !u.escaping;
export const siblings = (a, b) => a !== b && a.parents.some((p) => b.parents.includes(p));
export function isKin(a, b) {
  return a.parents.includes(b) || b.parents.includes(a) || siblings(a, b);
}
export function siblingsOf(u) {
  const out = [];
  for (const p of u.parents) for (const c of p.children) if (c !== u && !out.includes(c)) out.push(c);
  return out;
}
// Le lien qui unit u à v (du point de vue de u), ou null.
export function linkOf(u, v) {
  if (u.spouse === v) return 'spouse';
  if (u.children.includes(v)) return 'child';
  if (u.parents.includes(v)) return 'parent';
  if (siblings(u, v)) return 'sibling';
  return null;
}

export class Social {
  constructor(game) {
    this.game = game;
    this.t = 0;
    this.phase = 0;
    this.buf = [];
    game.bus.on('death', ({ victim, killer }) => this.onDeath(victim, killer));
    game.bus.on('life', (e) => { if (e.kind === 'oldage') this.onDeath(e.u, null); });
    game.bus.on('slave', (e) => { if (e.kind === 'capture') this.onCapture(e.t, e.a); });
    game.bus.on('newYear', () => this.year());
    // épargné par un ennemi de l'autre sexe : parfois, le début d'un amour interdit
    game.bus.on('legend', (e) => { if (e.kind === 'spare') this.spared(e.t, e.a); });
  }

  emit(kind, data) { this.game.bus.emit('family', { kind, ...data }); }

  // ---------------------------------------------------------------- opinions
  opinion(u, o) { return (u.bonds && u.bonds.get(o)) || 0; }

  // Change l'opinion de u envers o (et la garde parmi ses relations marquantes).
  shift(u, o, n, keep = false) {
    if (!u.bonds) u.bonds = new Map();
    const v = Math.max(-100, Math.min(100, (u.bonds.get(o) || 0) + n));
    u.bonds.set(o, Math.round(v * 10) / 10);
    if (u.bonds.size > MAX_BONDS) this.trim(u, keep ? o : null);
  }

  setOpinion(u, o, v) { this.shift(u, o, v - this.opinion(u, o)); }

  // On oublie la relation la plus tiède (jamais le conjoint, la famille proche, l'amant,
  // ni celui qu'on courtise ; un célibataire tient davantage à ses prétendants).
  trim(u, keep = null) {
    let worst = null, wv = Infinity;
    const single = !u.spouse && u.ageGroup === 'adult';
    for (const [o, v] of u.bonds) {
      if (o === keep || o === u.spouse || o === u.lover || o === u.nemesis || o === u.forbidden || o === u.longing || o === u.sweetheart || isKin(u, o)) continue;
      const a = Math.abs(v) - (o.alive ? 0 : 50) + (single && v > 0 && o.persona.sex !== u.persona.sex && !o.spouse ? 30 : 0);
      if (a < wv) { wv = a; worst = o; }
    }
    if (worst) u.bonds.delete(worst);
  }

  // ---------------------------------------------------------------- boucle
  update(dt) {
    this.t += dt;
    if (this.t < STEP) return;
    this.t -= STEP;
    const g = this.game, ph = this.phase = (this.phase + 1) % SLICES;
    for (const u of g.units) {
      if (u.id % SLICES !== ph || !free(u) || u.still) continue;
      this.mingle(u);
      if (u.pineT && g.time >= u.pineT) { this.sorrowDeath(u, u.faithfulTo, 'widow'); continue; }
      if (u.ageGroup === 'child') { if (!u.sweetheart && u.age >= 3) this.youth(u); continue; }
      if (u.spouse && !u.spouse.alive && !u.spouse.ko) u.spouse = null;
      if (u.lover && (!free(u.lover) || u.lover.lover !== u)) u.lover = null;
      if (u.forbidden && (!free(u.forbidden) || u.forbidden.forbidden !== u)) u.forbidden = null;
      if (u.ageGroup !== 'adult' || u.runTo) continue;
      if (u.forbidden) this.secret(u);
      else if (u.longing) this.pine(u);
      else if (!u.spouse) { if (!this.forbiddenSpark(u)) this.court(u); }
      else if (u.lover) this.affairRisk(u);
      else this.temptation(u);
    }
  }

  // Les gens qui vivent côte à côte apprennent à s'aimer (ou à se détester).
  mingle(u) {
    const g = this.game, near = g.grid.query(u.x, u.y, 2.5, this.buf);
    let n = 0;
    for (let i = 0; i < near.length && n < 5; i++) {
      const o = near[i];
      if (o === u || !free(o) || o.ko) continue;
      if (g.diplomacy.hostile(u, o)) continue;
      n++;
      let d = 0.5 + compat(u, o) * 0.45;
      if (u.home && o.home === u.home) d += 0.3;
      if (u.job && o.job === u.job) d += 0.25;
      if (u.clan && o.clan === u.clan) d += 0.3;
      if (u.slave && o.slave) d += 0.5;                  // compagnons de chaînes
      if (u.slave && o.slave == null && o.faction === u.faction && o.home === u.home) d -= 0.3; // ses maîtres
      if (o === u.spouse) d += u.lover ? -0.2 : 0.6;     // un couple se soude (sauf s'il y a un autre)
      if (u.type !== o.type) d -= 0.4;
      // la passion : un peu plus vite vers l'autre sexe, à âge proche
      if (u.ageGroup === 'adult' && o.ageGroup === 'adult' && u.persona.sex !== o.persona.sex && Math.abs(u.age - o.age) < 12) d += 0.25;
      this.shift(u, o, d * rand(0.6, 1.4));
    }
  }

  // ---------------------------------------------------------------- l'amour
  canMarry(u, o) {
    return o !== u && free(o) && !o.ko && !o.spouse && o.ageGroup === 'adult' && o.type === u.type
      && o.persona.sex !== u.persona.sex && Math.abs(o.age - u.age) <= 16
      && !(o.mourn > this.game.time) && !isKin(u, o) && !!o.slave === !!u.slave
      && !this.game.diplomacy.hostile(u, o);
  }

  court(u) {
    if (u.mourn > this.game.time || !u.bonds || u.faithfulTo) return;
    // l'amour d'enfance d'abord
    const sw = u.sweetheart;
    if (sw && this.canMarry(u, sw) && this.opinion(sw, u) >= 30) { if (Math.random() < 0.3) this.marry(u, sw); return; }
    if (this.unrequited(u)) return;
    let best = null, bv = LOVE;
    for (const [o, v] of u.bonds) if (v > bv && this.canMarry(u, o) && this.opinion(o, u) >= LOVE * 0.6) { best = o; bv = v; }
    const eager = this.game.ambitions.wants(u, 'family') ? 1.8 : 1; // il rêve d'une grande famille
    if (best) { if (Math.random() < (0.06 + (bv - LOVE) * 0.004) * eager) this.marry(u, best); return; }
    // personne en vue : on cherche quelqu'un de libre autour de soi (le flirt), de préférence
    // celui qu'on aime déjà un peu et dont le caractère s'accorde au sien
    const near = this.game.grid.query(u.x, u.y, 8, this.buf);
    let pick2 = null, ps = -Infinity;
    for (let i = 0; i < near.length; i++) {
      const o = near[i];
      if (!this.canMarry(u, o) || this.opinion(o, u) < -10) continue;
      const sc = this.opinion(u, o) + compat(u, o) * 10 - Math.abs(o.age - u.age) + Math.random() * 10;
      if (sc > ps) { ps = sc; pick2 = o; }
    }
    if (!pick2) return;
    const d = (2 + compat(u, pick2) * 0.5) * eager;
    this.shift(u, pick2, d * rand(0.8, 1.6), true);
    this.shift(pick2, u, d * rand(0.5, 1.2), true);
  }

  marry(a, b) {
    const g = this.game, fx = g.effects;
    const man = a.persona.sex === 'male' ? a : b, wife = man === a ? b : a;
    a.spouse = b; b.spouse = a;
    a.lover = b.lover = null;
    this.setOpinion(a, b, Math.max(80, this.opinion(a, b)));
    this.setOpinion(b, a, Math.max(80, this.opinion(b, a)));
    a.married = b.married = g.clock.year;
    g.nemesis.remember(a, 'married', b);
    g.nemesis.remember(b, 'married', a);
    // les prétendants éconduits en veulent au marié ; les plus épris ne s'en remettent pas
    for (const [x, who] of [[a, b], [b, a]]) {
      for (const [o, v] of x.bonds) if (o.bonds && o !== who && v > 0 && this.opinion(o, x) > 60 && o.persona.sex !== x.persona.sex && !o.spouse && o.ageGroup === 'adult' && !isKin(o, x)) {
        this.shift(o, who, -35);
        g.nemesis.remember(o, 'heartbroken', x);
        if (this.opinion(o, x) >= 75 && !o.longing && !o.faithfulTo && o.ageGroup === 'adult') { o.longing = x; o.grief = o.sweetheart === x ? 0.3 : 0.1; }
      }
      // l'amour d'enfance trahi
      const sw = x.sweetheart;
      if (sw && sw !== who) {
        if (sw.sweetheart === x) sw.sweetheart = null;
        if (free(sw) && sw.ageGroup === 'adult' && !sw.spouse && !sw.longing) { sw.longing = x; sw.grief = 0.3; g.nemesis.remember(sw, 'heartbroken', x); }
        x.sweetheart = null;
      }
    }
    a.longing = b.longing = null;
    a.forbidden = b.forbidden = null;
    const sweet = a.sweetheart === b;
    // elle rejoint le village de son mari (sauf esclave ou si c'est elle qui règne)
    const from = wife.home, to = man.home;
    if (to && from !== to && !wife.slave && !wife.ruler && !(from && from.chief === wife)) {
      if (from) from.members.delete(wife);
      to.members.add(wife);
      wife.home = to;
      g.work.release(wife);
      wife.raid = null;
    }
    const k1 = from && from.kingdom, k2 = to && to.kingdom;
    if (k1 && k2 && k1 !== k2) { const r = g.diplomacy.rel(k1, k2); r.opinion = Math.min(100, r.opinion + (a.ruler || b.ruler || this.royal(a) || this.royal(b) ? 30 : 12)); }
    for (let i = 0; i < 3; i++) fx.heart((a.sx + b.sx) / 2 + rand(-8, 8), (a.sy + b.sy) / 2, '#ec5a7a', 24 + i * 6);
    fx.sparkle((a.sx + b.sx) / 2, (a.sy + b.sy) / 2 - 10, ['#ffe07a', '#ffffff', '#ffb0c8'], 14);
    fx.text(a.sx, a.sy - 40, pick(['Oui !', 'Pour la vie.', 'Je le veux.', 'Toi et moi.']), '#ffb0c8');
    for (const u of [a, b]) if (u.state === 'idle' || u.isCivilian) { u.setAnim('cheer', true); u.cheer = 1.2; }
    this.emit('wedding', { a: man, b: wife, k1, k2, sweet, mixed: a.type !== b.type });
  }

  royal(u) { return u.parents.some((p) => p.ruler); }

  separate(a, b, why = 'divorced') {
    if (a.spouse === b) a.spouse = null;
    if (b.spouse === a) b.spouse = null;
    this.game.nemesis.remember(a, why, b);
    this.game.nemesis.remember(b, why, a);
  }

  // ---------------------------------------------------------------- liaisons
  temptation(u) {
    if (!u.bonds) return;
    const sp = u.spouse, cold = this.opinion(u, sp);
    let p = 0.002 + (cold < 30 ? 0.015 : 0) + (cold < 0 ? 0.03 : 0);
    if (u.persona.temper === 'cruel' || u.persona.temper === 'berserk') p += 0.004;
    if (Math.random() >= p) return;
    for (const [o, v] of u.bonds) {
      if (v < 70 || o === sp || !free(o) || o.ageGroup !== 'adult' || o.persona.sex === u.persona.sex || o.type !== u.type || isKin(u, o) || o.lover) continue;
      if (this.opinion(o, u) < 50) continue;
      u.lover = o; o.lover = u;
      this.game.effects.heart(u.sx, u.sy, '#b04a8a', 30);
      return;
    }
  }

  affairRisk(u) {
    // un amant lui aussi marié double les risques ; à la longue tout se sait
    let p = 0.004 + (u.lover.spouse ? 0.002 : 0);
    const sp = u.spouse;
    if (sp && free(sp) && Math.hypot(sp.x - u.x, sp.y - u.y) < 3 && Math.hypot(u.lover.x - u.x, u.lover.y - u.y) < 2) p += 0.05; // pris sur le fait
    if (Math.random() < p) this.discover(u);
  }

  discover(u) {
    const g = this.game, lover = u.lover, sp = u.spouse;
    u.lover = null;
    if (lover && lover.lover === u) lover.lover = null;
    // les enfants de cette liaison sont reconnus bâtards
    for (const ch of [...u.children, ...(lover ? lover.children : [])]) if (ch.trueFather && (ch.trueFather === u || ch.trueFather === lover)) ch.bastard = true;
    for (const b of [sp, lover && lover.spouse]) {
      if (!b || !free(b)) continue;
      const cheat = b === sp ? u : lover, rival = b === sp ? lover : u;
      if (!rival) continue;
      this.setOpinion(b, cheat, Math.min(-50, this.opinion(b, cheat) - 80));
      this.setOpinion(b, rival, -100);
      g.nemesis.remember(b, 'betrayed', cheat);
      g.effects.text(b.sx, b.sy - 40, pick(['Traître !', 'Comment as-tu pu ?', 'Avec lui ?!', 'Je le savais…']), '#ff8a8a');
      const T = b.persona.temper;
      let what;
      if (b.role === 'soldier' && free(rival) && Math.random() < (JEALOUS[T] ?? 0.3)) {
        b.nemesis = rival; // jalousie : il veut la peau de l'amant
        what = 'jealous';
      } else if (Math.random() < (FORGIVE[T] ?? 0.2)) what = 'forgive';
      else { this.separate(b, cheat); what = 'divorce'; }
      this.emit('affair', { u: cheat, lover: rival, b, what });
    }
  }

  // ---------------------------------------------------------------- deuils
  onDeath(v, killer) {
    const g = this.game;
    if (v.remove && !v.alive) return;
    const sp = v.spouse;
    if (sp && sp.spouse === v) {
      sp.spouse = null;
      sp.widowOf = v;
      sp.mourn = g.time + MOURNING;
      g.nemesis.remember(sp, 'widowed', v);
      if (free(sp)) {
        g.effects.text(sp.sx, sp.sy - 40, pick(['Non !', 'Mon amour…', 'Pourquoi ?!', '…']), '#cfd6e4');
        g.effects.heart(sp.sx, sp.sy, '#5a5f70', 30);
      }
      this.fidelity(sp, v, killer);
    }
    if (v.lover && v.lover.lover === v) v.lover.lover = null;
    // amour de jeunesse, amour interdit : celui qui reste
    const sw = v.sweetheart;
    if (sw && sw.sweetheart === v && sw !== sp && sw.alive) {
      g.nemesis.remember(sw, 'lost_sweetheart', v);
      if (!sw.spouse) this.fidelity(sw, v, killer);
    }
    const fb = v.forbidden;
    if (fb && fb.forbidden === v && fb.alive) {
      fb.forbidden = null;
      g.nemesis.remember(fb, 'lost_love', v);
      if (!fb.spouse) this.fidelity(fb, v, killer);
    }
    // celui qui l'aimait sans retour
    if (v.bonds) for (const o of v.bonds.keys()) if (o.longing === v && o.alive) { o.longing = null; o.grief = 0; g.nemesis.remember(o, 'lost_love', v); if (Math.random() < 0.35) this.fidelity(o, v, killer); }
    // les proches : souvenir, et parfois serment de vengeance
    const kin = [];
    if (sp && sp.alive) kin.push([sp, 'spouse']);
    for (const p of v.parents) if (p.alive) kin.push([p, 'child']);
    for (const c of v.children) if (c.alive && c.ageGroup !== 'child') kin.push([c, 'parent']);
    for (const s of siblingsOf(v)) if (s.alive && s.ageGroup !== 'child') kin.push([s, 'sibling']);
    if (v.bonds) for (const [o, x] of v.bonds) if (x >= FRIEND && o.alive && this.opinion(o, v) >= FRIEND && !kin.some((k) => k[0] === o)) kin.push([o, 'friend']);
    const MEM = { spouse: null, child: 'lost_child', parent: 'lost_parent', sibling: 'lost_sibling', friend: 'lost_friend' };
    let vows = 0;
    for (const [r, link] of kin) {
      if (MEM[link]) g.nemesis.remember(r, MEM[link], v);
      if (!killer || killer === r || !free(killer) || killer.ko || r.nemesis || vows >= 3) continue;
      if (linkOf(r, killer)) continue; // on ne jure pas la mort d'un des siens… (sauf jalousie, gérée ailleurs)
      this.setOpinion(r, killer, -100);
      if (r.ageGroup !== 'adult' || r.slave || r.ruler && r.role !== 'soldier') continue;
      let p = (AVENGE_LINK[link] || 0) * (AVENGE_TEMPER[r.persona.temper] ?? 1);
      if (r.role !== 'soldier') p *= link === 'spouse' || link === 'child' ? 0.3 : 0.1; // prendre les armes coûte
      if (Math.random() >= p) continue;
      const took = r.role !== 'soldier';
      if (took) g.population.toArms(r);
      r.nemesis = killer;
      vows++;
      g.effects.text(r.sx, r.sy - 44, pick(['Tu paieras pour ça !', 'Je te retrouverai.', 'Vengeance !', 'Sur ma vie, tu mourras.']), '#ff6a5a');
      this.emit('vow', { u: r, v, killer, link, took });
    }
  }

  // Un esclave enlevé : son conjoint guerrier jure la perte du ravisseur.
  onCapture(t, a) {
    const sp = t.spouse;
    if (!sp || !free(sp) || !a) return;
    this.setOpinion(sp, a, -100);
    this.game.nemesis.remember(sp, 'spouse_taken', t);
    if (sp.role === 'soldier' && !sp.nemesis && sp.ageGroup === 'adult') {
      sp.nemesis = a;
      this.emit('vow', { u: sp, v: t, killer: a, link: 'spouse', taken: true });
    }
  }

  // ---------------------------------------------------------------- amours impossibles
  // Fidélité par-delà la mort : le veuf, l'amour de jeunesse, l'amant interdit qui reste.
  fidelity(u, v, killer) {
    const g = this.game, T = u.persona.temper;
    const bond = this.opinion(u, v), years = u.married != null && u.widowOf === v ? g.clock.year - u.married : 0;
    // (un sur cinq environ pour un veuf ; bien plus pour un amour de jeunesse ou un vieux couple)
    let p = Math.min(0.12, Math.max(0, (bond - 85) / 100)) + Math.min(0.25, years * 0.015);
    if (u.sweetheart === v) p += 0.4;
    if (u.forbidden === v || u.longing === v) p += 0.12;
    p += { calm: 0.05, careful: 0.05, brave: 0.03, coward: 0, cruel: -0.1, berserk: -0.05 }[T] || 0;
    if (u.ageGroup === 'elder') p += 0.15;
    else if (u.age < 25) p -= 0.08;
    if (Math.random() >= Math.min(0.85, p)) return false;
    u.faithfulTo = v;
    u.longing = null;
    g.nemesis.remember(u, 'faithful', v);
    // un vieux couple : celui qui reste s'éteint parfois de chagrin peu après
    if ((u.ageGroup === 'elder' || u.age >= ELDER_AT - 5) && years >= 8 && Math.random() < 0.45) u.pineT = g.time + rand(15, 70);
    const big = u.sweetheart === v || u.pineT;
    this.emit('faithful', { u, v, killed: !!killer, sweet: u.sweetheart === v, big });
    return true;
  }

  // Deux enfants inséparables : un amour de jeunesse.
  youth(u) {
    if (!u.bonds) return;
    for (const [o, v] of u.bonds) {
      if (v < 55 || o.sweetheart || !free(o) || o.type !== u.type || o.persona.sex === u.persona.sex || isKin(u, o) || o.age < 3 || Math.abs(o.age - u.age) > 3) continue;
      if (this.opinion(o, u) < 45 || Math.random() > 0.08) continue;
      u.sweetheart = o; o.sweetheart = u;
      this.game.effects.heart((u.sx + o.sx) / 2, (u.sy + o.sy) / 2, '#ffb0c8', 20);
      return;
    }
  }

  // Tombe-t-il amoureux de quelqu'un qui ne l'aime pas (ou qui est pris) ?
  unrequited(u) {
    if (u.faithfulTo) return false;
    for (const [o, v] of u.bonds) {
      if (v < 75 || !free(o) || o.ageGroup !== 'adult' || o.persona.sex === u.persona.sex || isKin(u, o)) continue;
      if (!(o.spouse || this.opinion(o, u) < 15)) continue;
      if (Math.random() > 0.15) continue;
      u.longing = o;
      u.grief = 0;
      return true;
    }
    return false;
  }

  // L'amour sans retour : il soupire, refuse les autres, et son chagrin monte.
  pine(u) {
    const g = this.game, o = u.longing;
    if (!free(o)) { u.longing = null; u.grief = 0; return; }
    // l'autre l'aime enfin, et il est libre : le bonheur
    if (this.canMarry(u, o) && this.opinion(o, u) >= LOVE * 0.6) { if (Math.random() < 0.3) this.marry(u, o); return; }
    const T = u.persona.temper;
    // il finit (parfois) par passer à autre chose
    if (Math.random() < 0.004 * ({ cruel: 2, berserk: 1.5, brave: 1.2 }[T] || 1)) {
      u.longing = null; u.grief = 0;
      this.shift(u, o, -30);
      g.nemesis.remember(u, 'moved_on', o);
      return;
    }
    u.grief = Math.min(1, (u.grief || 0) + 0.0045 * ({ careful: 1.3, calm: 1.1, coward: 1.4, brave: 0.8, cruel: 0.6, berserk: 0.7 }[T] || 1));
    if (Math.hypot(o.x - u.x, o.y - u.y) < 3 && Math.random() < 0.06) {
      g.effects.text(u.sx, u.sy - 38, pick(['Si seulement…', '…', 'Regarde-moi…', 'Un jour, peut-être.']), '#c8b8d8');
      g.effects.heart(u.sx, u.sy, '#7a6a8a', 30);
    }
    if (u.grief < 1) return;
    // le chagrin déborde
    const rival = o.spouse;
    if ((T === 'cruel' || T === 'berserk') && rival && free(rival) && u.role === 'soldier' && !u.nemesis) {
      u.nemesis = rival;
      u.grief = 0.4;
      g.effects.text(u.sx, u.sy - 40, pick(['Il ne la mérite pas.', 'Elle sera à moi.', 'Tu me l\'as pris.']), '#ff8a8a');
      this.emit('longing', { u, o, rival, what: 'jealous' });
    } else if ((T === 'brave' || (T !== 'coward' && T !== 'careful' && Math.random() < 0.4)) && !u.slave) {
      if (u.role !== 'soldier') g.population.toArms(u);
      u.longing = null; u.grief = 0;
      g.nemesis.remember(u, 'forget_war', o);
      g.effects.text(u.sx, u.sy - 40, 'Que la guerre me fasse oublier.', '#cfd6e4');
      this.emit('longing', { u, o, what: 'war' });
    } else this.sorrowDeath(u, o, 'longing');
  }

  // Mourir de chagrin : il s'éteint doucement, sans blessure.
  sorrowDeath(u, of, why) {
    const g = this.game;
    u.pineT = null;
    if (!u.alive) return;
    u.hp = 0;
    u.die();
    u.setAnim('ko', true);
    u.sorrow = true;
    g.effects.heart(u.sx, u.sy, '#5a5f70', 28);
    if (of) this.emit('sorrow', { u, of, why });
    g.bus.emit('death', { victim: u, killer: null, sorrow: true });
  }

  // Pourquoi ces deux-là ne peuvent-ils pas s'aimer au grand jour ? (null : rien ne l'interdit)
  obstacle(u, o) {
    if (this.game.diplomacy.hostile(u, o) || (u.home && o.home && u.home.kingdom !== o.home.kingdom && u.faction !== o.faction)) return 'enemy';
    if (!!u.slave !== !!o.slave) return 'slave';
    if (u.type !== o.type) return 'type';
    return null;
  }

  // Une passion naît là où elle ne devrait pas.
  forbiddenSpark(u) {
    if (!u.bonds || u.faithfulTo || u.ruler) return false;
    for (const [o, v] of u.bonds) {
      if (v < 60 || !free(o) || o.ko || o.spouse || o.forbidden || o.ruler || o.ageGroup !== 'adult' || o.persona.sex === u.persona.sex || isKin(u, o)) continue;
      if (Math.abs(o.age - u.age) > 16 || this.opinion(o, u) < 50 || !this.obstacle(u, o)) continue;
      u.forbidden = o; o.forbidden = u;
      u.longing = o.longing = null;
      this.game.effects.heart(u.sx, u.sy, '#c03a5a', 30);
      return true;
    }
    return false;
  }

  // Un amour interdit finit toujours par se dénouer.
  secret(u) {
    const g = this.game, o = u.forbidden;
    if (u.id > o.id) return; // un seul des deux décide pour le couple
    const why = this.obstacle(u, o);
    if (!why) { this.marry(u, o); return; } // la paix est revenue : plus rien ne les sépare
    if (why === 'type') { if (Math.random() < 0.03) this.marry(u, o); return; } // mariage mixte, au grand jour
    if (why === 'slave') {
      // le maître (ou l'homme libre) affranchit celui qu'il aime, sauf s'il est cruel
      const master = u.slave ? o : u, slave = u.slave ? u : o;
      if (master.persona.temper === 'cruel' || Math.random() >= 0.01) return;
      g.slavery.submit(slave);
      g.nemesis.remember(slave, 'freed_for_love', master);
      this.emit('freed', { u: master, o: slave });
      this.marry(master, slave);
      return;
    }
    // royaumes ennemis : la fuite… ou la découverte
    const r = Math.random();
    if (r < 0.014) this.elope(u, o);
    else if (r < 0.021) this.caught(Math.random() < 0.5 ? u : o);
  }

  // Ils quittent tout : leurs villages, leurs armes, leurs royaumes, pour vivre ensemble au loin.
  elope(a, b) {
    const g = this.game, w = g.world;
    const ka = a.home && a.home.kingdom, kb = b.home && b.home.kingdom;
    // un lieu libre, loin de tout village
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    let spot = null;
    for (let i = 0; i < 60 && !spot; i++) {
      const ang = rand(0, Math.PI * 2), d = rand(12, 26), x = mx + Math.cos(ang) * d, y = my + Math.sin(ang) * d;
      if (x < 3 || y < 3 || x > w.w - 3 || y > w.h - 3 || !w.walkable(x, y)) continue;
      if (g.camps.some((c) => !c.dead && Math.hypot(c.x - x, c.y - y) < 13)) continue;
      spot = { x, y };
    }
    if (!spot) return;
    for (const [u, p] of [[a, b], [b, a]]) {
      this.unbind(u);
      u.runTo = { x: spot.x + rand(-0.8, 0.8), y: spot.y + rand(-0.8, 0.8), t: 90, elope: p };
      g.nemesis.remember(u, 'eloped', p);
      g.effects.text(u.sx, u.sy - 40, pick(['Partons.', 'Rien ne nous séparera.', 'Loin d\'ici.']), '#ffb0c8');
    }
    // l'enlèvement d'un enfant de roi peut déclencher une guerre
    let war = false;
    if (ka && kb && ka !== kb) {
      g.diplomacy.offend(ka, kb, 15);
      g.diplomacy.offend(kb, ka, 15);
      const royal = this.royal(a) ? ka : this.royal(b) ? kb : null;
      const r = royal && g.diplomacy.rel(ka, kb);
      if (r && r.state !== 'war' && Math.random() < 0.45) { g.diplomacy.declare(royal, royal === ka ? kb : ka, r); war = true; }
    }
    this.emit('elope', { a, b, ka, kb, war });
  }

  // Il quitte son rang : plus d'esclavage, plus de village, plus d'armes.
  unbind(u) {
    const g = this.game, s = u.slave;
    if (s) {
      s.master.members.delete(u);
      u.formerSlave = { kingdom: s.master.kingdom, place: s.master.place, by: s.by };
      u.faction = s.origin;
      u.slave = null;
      u.front = null;
    }
    if (u.home) u.home.members.delete(u);
    if (u.home && u.home.chief === u) u.home.chief = null;
    u.home = null;
    u.raid = null;
    if (u.duel && u.duel.duel === u) u.duel.duel = null;
    u.duel = null;
    g.work.release(u);
    u.setLoad && u.setLoad(null);
    if (u.role !== 'civilian') { u.role = 'civilian'; u.job = rollJob(); }
    u.setLevel(u.level);
    u.refreshVariant();
  }

  // Les fugitifs arrivent (AISystem.runHome) : le second rejoint le village fondé par le premier.
  arrive(u, p) {
    const g = this.game;
    if (p.home && !p.runTo && !p.home.dead) { u.home = p.home; p.home.members.add(u); }
    else g.assignHome(u, true);
    if (u.home && p.runTo && p.runTo.elope === u) Object.assign(p.runTo, { x: u.home.x, y: u.home.y, camp: u.home });
    if (u.home && p.home === u.home && !u.spouse && !p.spouse && free(p)) this.marry(u, p);
  }

  // Les amants sont pris : selon le souverain, l'exécution ou la séparation.
  caught(u) {
    const g = this.game, o = u.forbidden, k = u.home && u.home.kingdom, king = k && k.king;
    u.forbidden = o.forbidden = null;
    const T = king && king.alive ? king.persona.temper : 'calm';
    if (king && king.alive && king !== u && (T === 'cruel' || T === 'berserk') && Math.random() < 0.6) {
      g.effects.text(u.sx, u.sy - 40, pick(['Traître à son sang !', 'Qu\'on l\'exécute !']), '#ff6a5a');
      this.emit('caught', { u, o, king, what: 'executed' });
      g.combat.kill(u, king, { noKO: true, executed: true });
      return;
    }
    // séparés de force : l'amour continue… sans espoir
    for (const [x, y] of [[u, o], [o, u]]) { if (!x.spouse) { x.longing = y; x.grief = 0.35; } g.nemesis.remember(x, 'separated', y); }
    this.emit('caught', { u, o, king, what: 'separated' });
  }

  spared(t, a) {
    if (!t || !a || t.persona.sex === a.persona.sex || t.ageGroup !== 'adult' || a.ageGroup !== 'adult' || t.spouse || a.spouse) return;
    if (Math.random() > 0.15) return;
    this.shift(t, a, 65, true);
    this.shift(a, t, 55, true);
  }

  // ---------------------------------------------------------------- succession
  // Les frères et sœurs de l'héritier peuvent lui contester le trône (duel).
  rivalry(k, heir, old) {
    const g = this.game;
    if (!heir || heir.role !== 'soldier' || heir.duel) return;
    const rivals = siblingsOf(heir).filter((s) => free(s) && !s.ko && s.role === 'soldier' && s.ageGroup === 'adult' && !s.duel && !s.slave && s.home && s.home.kingdom === k);
    for (const s of rivals) {
      const T = s.persona.temper;
      let p = { cruel: 0.5, berserk: 0.4, brave: 0.2, careful: 0.05, calm: 0.03, coward: 0 }[T] ?? 0.1;
      if (this.opinion(s, heir) < RIVAL) p += 0.35;
      if (s.bastard) p += 0.2;                    // le bâtard réclame ce qu'on lui refuse
      if (s.renown > heir.renown * 1.5) p += 0.15;
      if (Math.random() >= p) continue;
      s.duel = heir; heir.duel = s; s.duelT = heir.duelT = 45;
      this.setOpinion(s, heir, -80);
      this.setOpinion(heir, s, Math.min(this.opinion(heir, s), -40));
      g.effects.text(s.sx, s.sy - 44, pick(['Ce trône est à moi !', 'Père aurait voulu que ce soit moi.', 'Affronte-moi, frère !']), '#ff8a5a');
      g.bus.emit('war', { kind: 'duel', k, u: s, king: heir });
      return;
    }
  }

  // ---------------------------------------------------------------- chaque année
  year() {
    // les morts (sauf les proches) et les simples connaissances quittent les relations ;
    // les liens de famille durent
    for (const u of this.game.units) {
      if (!u.alive || !u.bonds) continue;
      for (const [o, v] of u.bonds) {
        if (o === u.widowOf || o === u.spouse || o === u.faithfulTo || o === u.sweetheart || o === u.longing || isKin(u, o)) continue;
        if ((!o.alive && !o.ko && !o.remove) || Math.abs(v) < 6) u.bonds.delete(o); // morts oubliés, simples connaissances
      }
      if (u.widowOf && !u.faithfulTo && !(u.mourn > this.game.time) && !u.spouse && Math.random() < 0.3) u.widowOf = null;
    }
  }

  // Liens de naissance : les parents aiment leur enfant, les frères se connaissent.
  born(child, mother, father) {
    this.setOpinion(child, mother, 70);
    this.setOpinion(child, father, 60);
    this.shift(mother, child, 80);
    this.shift(father, child, 70);
  }
}
