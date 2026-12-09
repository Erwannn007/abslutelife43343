import { areHostile } from '../entities/factions.js';
import { Kingdom } from '../entities/Kingdom.js';
import { SLAVER } from './Slavery.js';
import { rand, pick } from '../core/rng.js';
import { renownTier } from './Nemesis.js';
import { laws } from '../core/laws.js';

// Guerres et politique (conception §5.5 et §7).
//  - Relations entre royaumes : paix (méfiance entre peuples différents : on défend son
//    territoire), guerre, alliance. Une opinion de -100 à 100 bouge avec les morts, les
//    captures, les chasses aux esclaves, les frontières qui se touchent, le temps qui passe.
//  - L'hostilité se juge par royaume : deux royaumes orcs peuvent se faire la guerre, un
//    royaume orc et un royaume gobelin peuvent s'allier.
//  - En guerre, un capitaine mène une armée contre le village ennemi le plus proche ; un
//    village sans défenseurs est conquis (il change de royaume, ses esclaves sont libérés,
//    une partie des vaincus est enchaînée par les esclavagistes). Un royaume sans village
//    est absorbé.
//  - Politique interne : duel pour le trône (un guerrier plus renommé que le roi le défie),
//    assassinat (un ambitieux poignarde le souverain et prend sa place, ou y laisse la vie),
//    sécession d'un village lointain.
//  - Sièges : un village entouré de remparts ferme ses portes à l'approche de l'armée ; les
//    assaillants abattent un pan ou la porte avant d'entrer. Trahisons : un lâche passe à
//    l'ennemi quand tout semble perdu, un traître ouvre les portes.
//  - Les esclavagistes envoient leurs esclaves en première ligne.
const AGGR = { berserk: 0.25, cruel: 0.2, brave: 0.1, careful: -0.05, calm: -0.1, coward: -0.1 };
// haines ancestrales entre peuples (l'opinion baisse chaque année)
const FOES = { 'elf|orc': 1, 'dwarf|goblin': 1, 'demon|samurai': 1, 'undead|knight': 1, 'elf|undead': 1, 'insect|knight': 1 };
const PEOPLE_AGGR = { orc: 0.14, goblin: 0.1, samurai: 0.05, knight: 0.03, bear: 0, roman: 0.1, ottoman: 0.09, viking: 0.13, elf: 0.02, dwarf: 0.03, lizard: 0.06, egypt: 0.06, mongol: 0.16, undead: 0.15, demon: 0.14, insect: 0.13 }; // goût de la guerre
const CAMPAIGN = 90;      // durée d'une campagne (s de jeu)
const CONQUER = 6;        // secondes sans défenseur pour prendre un village
const FODDER = 0.3;       // goût de l'esclavage à partir duquel on envoie ses esclaves au front

export const RELATION_LABEL = { peace: 'Paix', war: 'Guerre', alliance: 'Alliance' };

export class Diplomacy {
  constructor(game) {
    this.game = game;
    this.rels = new Map();
    this.gen = 0; // change quand la table des relations est vidée ou rechargée
    this.t = 0;
    game.bus.on('newYear', () => this.year());
    game.bus.on('death', ({ victim, killer }) => this.onDeath(victim, killer));
    game.bus.on('slave', (e) => {
      if (e.kind === 'capture') this.grievance(e.a, e.t, 15);
      if (e.kind === 'raid') this.offend(e.c.kingdom, e.target.kingdom, 20);
    });
  }

  clear() { this.rels.clear(); this.gen++; this.t = 0; this.past = []; }

  // Fin d'une guerre : on la garde dans l'histoire (fenêtre des guerres, 12 dernières).
  endWar(r) {
    if (r.state !== 'war') return;
    const d = r.dead || {}, t = r.taken || {}, score = (k, o) => (t[k.id] || 0) * 10 + (d[o.id] || 0) - (d[k.id] || 0);
    const sa = score(r.a, r.b) + (r.b.fallen ? 100 : 0), sb = score(r.b, r.a) + (r.a.fallen ? 100 : 0);
    const winner = Math.abs(sa - sb) < 3 ? null : sa > sb ? r.a : r.b;
    if (!this.past) this.past = [];
    this.past.unshift({ a: r.a, b: r.b, since: r.since, end: this.game.clock.year, dead: { ...d }, taken: { ...t }, winner });
    if (this.past.length > 12) this.past.length = 12;
  }

  // (une compagnie de mercenaires louée compte pour son employeur : systems/Bands.js)
  kOf(u) { if (u && u.band) return u.band.hire || null; return u && u.home && !u.home.dead ? u.home.kingdom : null; }

  rel(a, b) {
    if (a === b) return { state: 'self', opinion: 100 };
    // relation gardée sur le royaume (lue des milliers de fois par pas par `hostile`)
    // (oubliée quand la table des relations est vidée ou rechargée : `gen`)
    let rc = a._rc;
    if (!rc || a._rcG !== this.gen) { rc = a._rc = new Map(); a._rcG = this.gen; }
    let r = rc.get(b);
    if (!r) rc.set(b, (r = this.relOf(a, b)));
    return r;
  }

  relOf(a, b) {
    const key = a.id < b.id ? a.id * 65536 + b.id : b.id * 65536 + a.id; // clé numérique (appelé très souvent)
    let r = this.rels.get(key);
    if (!r) {
      r = { a: a.id < b.id ? a : b, b: a.id < b.id ? b : a, state: 'peace', opinion: a.faction === b.faction ? 20 : -10, since: this.game.clock.year, truce: 0, losses: 0 };
      this.rels.set(key, r);
    }
    return r;
  }

  relationsOf(k) {
    const out = [];
    for (const r of this.rels.values()) if ((r.a === k || r.b === k) && !r.a.fallen && !r.b.fallen && this.game.contacts.linked(r.a, r.b)) out.push({ other: r.a === k ? r.b : r.a, ...r });
    return out;
  }

  atWar(a, b) { return a && b && a !== b && this.rel(a, b).state === 'war'; }

  // Deux individus sont-ils ennemis ?
  hostile(a, o) {
    if (a === o) return false;
    if (a.duel === o || o.duel === a) return true;
    if (a.nemesis === o || o.nemesis === a) return true; // vengeance personnelle, même entre voisins
    // bandes errantes (brigands, mercenaires sans contrat, nomades) : leurs propres règles
    const ba = a.band && !a.band.hire ? a.band : null, bo = o.band && !o.band.hire ? o.band : null;
    if (ba || bo) return this.game.bands.hostile(a, o, ba, bo);
    const ka = this.kOf(a), ko = this.kOf(o);
    if (ka && ko) {
      if (ka === ko) return false;
      const s = this.rel(ka, ko).state;
      if (s === 'war') return true;
      if (s === 'alliance') return false;
      // un marchand en voyage est respecté tant qu'on commerce avec son royaume
      if ((a.job === 'merchant' || o.job === 'merchant') && this.rel(ka, ko).opinion > -20) return false;
      return a.faction !== o.faction; // méfiance entre peuples différents
    }
    return areHostile(a.faction, o.faction);
  }

  offend(a, b, n) {
    if (!a || !b || a === b) return;
    const r = this.rel(a, b);
    r.opinion = Math.max(-100, r.opinion - n);
  }

  grievance(killer, victim, n) { this.offend(this.kOf(killer), this.kOf(victim), n); }

  onDeath(victim, killer) {
    const kv = this.kOf(victim), kk = this.kOf(killer);
    if (kv && kk && kv !== kk) {
      const r = this.rel(kv, kk);
      r.opinion = Math.max(-100, r.opinion - 3);
      if (r.state === 'war') { r.losses++; if (!r.dead) r.dead = {}; r.dead[kv.id] = (r.dead[kv.id] || 0) + 1; }
    }
  }

  power(k) { return k.members().filter((m) => m.role === 'soldier').length; }

  emit(kind, data) { this.game.bus.emit('war', { kind, ...data }); }

  // ---------------------------------------------------------------- relations, chaque année
  year() {
    const g = this.game, ks = g.kingdoms.alive, Y = g.clock.year;
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      const d = Math.hypot(a.capital.x - b.capital.x, a.capital.y - b.capital.y);
      if (!g.contacts.linked(a, b)) continue; // ils ne se connaissent pas (explorateurs, émissaires, commerce)
      const r = this.rel(a, b);
      // le temps et le voisinage
      r.opinion += r.state === 'alliance' ? 3 : r.state === 'war' ? -2 : a.faction === b.faction ? 4 : -3;
      if (d < 28) r.opinion -= 4; // frontières qui se frottent
      if (FOES[a.type.id + '|' + b.type.id] || FOES[b.type.id + '|' + a.type.id]) r.opinion -= 6; // haines ancestrales
      r.opinion = Math.max(-100, Math.min(100, r.opinion));
      if (r.state === 'peace') {
        const att = Math.random() < 0.5 ? a : b, def = att === a ? b : a;
        // le rêve du souverain : conquérir ce voisin-là, ou faire prospérer son royaume en paix
        const dream = att.king && att.king.ambition;
        const aggr = 0.12 + (PEOPLE_AGGR[att.type.id] || 0) + (att.king ? AGGR[att.king.persona.temper] || 0 : 0)
          + (dream && dream.kind === 'conquest' && dream.target === def ? 0.45 : 0) - (dream && dream.kind === 'prosper' ? 0.1 : 0)
          + g.faith.warLean(att); // ce qu'ils croient que leur dieu aime : la guerre ou la paix
        for (const [x, y] of [[a, b], [b, a]]) if (x.king && x.king.ambition && x.king.ambition.kind === 'conquest' && x.king.ambition.target === y) r.opinion = Math.max(-100, r.opinion - 8);
        const strong = this.power(att) >= Math.max(1, this.power(def) * 0.8);
        if (Y >= r.truce && r.opinion < -25 && strong && Math.random() < aggr * laws.aggr) this.declare(att, def, r);
        else if (r.opinion > 35 && Math.random() < 0.25 + (this.commonEnemy(a, b) ? 0.3 : 0)) { r.state = 'alliance'; r.since = Y; this.emit('alliance', { a, b }); }
      } else if (r.state === 'war') {
        const years = Y - r.since;
        // au moins une année entière de guerre avant de parler de paix
        if (years >= 1 && this.game.time - (r.startT || 0) >= 60 && Math.random() < 0.15 + 0.12 * (years - 1) + Math.min(0.3, r.losses * 0.02) + Math.max(0, -(g.faith.warLean(a) + g.faith.warLean(b)))) this.peace(r);
      } else if (r.state === 'alliance' && r.opinion < 10) {
        r.state = 'peace'; r.since = Y; this.emit('breakup', { a, b });
      }
    }
    this.politics();
  }

  commonEnemy(a, b) {
    for (const r of this.relationsOf(a)) if (r.state === 'war' && this.atWar(b, r.other)) return true;
    return false;
  }

  declare(att, def, r = this.rel(att, def)) {
    if (!laws.war) return; // loi du monde : pas de guerres
    // une guerre (complot, querelle royale) : chacun sait désormais qui est l'autre
    this.game.contacts.learn(att, def, 'war', null, true); this.game.contacts.learn(def, att, 'war', null, true);
    r.state = 'war';
    r.since = this.game.clock.year;
    r.startT = this.game.time;
    r.losses = 0;
    r.attacker = att;
    r.dead = {};   // morts de chaque camp (id du royaume → nombre), pour la fenêtre des guerres
    r.taken = {};  // villages pris par chaque camp
    this.emit('declare', { a: att, b: def });
    // les alliés du défenseur entrent en guerre à ses côtés
    for (const x of this.relationsOf(def)) if (x.state === 'alliance' && x.other !== att) {
      const r2 = this.rel(x.other, att);
      if (r2.state !== 'war') { r2.state = 'war'; r2.since = r.since; r2.startT = r.startT; r2.losses = 0; r2.attacker = att; r2.dead = {}; r2.taken = {}; this.emit('join', { a: x.other, b: att, ally: def }); }
    }
  }

  peace(r) {
    this.endWar(r);
    r.state = 'peace';
    r.since = this.game.clock.year;
    r.truce = r.since + 2;
    r.opinion = Math.max(r.opinion, -5);
    for (const u of this.game.units) if (u.raid && u.raid.kind === 'war' && (u.raid.k === r.a || u.raid.k === r.b)) { if (u.raid.target.siege) this.game.kingdoms.setGates(u.raid.target, false); u.raid = null; u.front = null; }
    this.emit('peace', { a: r.a, b: r.b });
  }

  // ---------------------------------------------------------------- campagnes
  update(dt) {
    this.t += dt;
    if (this.t < 1) return;
    const step = this.t;
    this.t = 0;
    const g = this.game;
    const camps = new Map();
    for (const u of g.units) if (u.raid && u.raid.kind === 'war') camps.set(u.raid, true);
    for (const c of camps.keys()) this.updateCampaign(c, step);
    for (const r of this.rels.values()) {
      if (r.state !== 'war' || r.a.fallen || r.b.fallen) { if (r.state === 'war' && (r.a.fallen || r.b.fallen)) { this.endWar(r); r.state = 'peace'; } continue; }
      for (const k of [r.a, r.b]) this.maybeMarch(k, k === r.a ? r.b : r.a);
    }
    // duels : ils durent un temps
    for (const u of g.units) if (u.duel) {
      u.duelT = (u.duelT || 40) - step;
      if (u.duelT <= 0 || !u.duel.alive && !u.duel.ko) { if (u.duel && u.duel.duel === u) u.duel.duel = null; u.duel = null; u.duelT = 0; }
    }
  }

  maybeMarch(k, enemy) {
    const g = this.game;
    if ((k.marchCd || 0) > g.time) return;
    if (g.units.some((u) => u.raid && u.raid.kind === 'war' && u.raid.k === k)) return;
    // on garde un défenseur par village quand on en a assez, les autres partent
    const all = k.members().filter((m) => m.role === 'soldier' && !m.raid && !m.duel && m.hp > m.maxHp * 0.6 && m !== k.king);
    const keep = new Set();
    if (all.length >= k.settlements.length + 2 && laws.army < 3) for (const s of k.settlements) { const d = all.find((m) => m.home === s && !keep.has(m)); if (d) keep.add(d); }
    let army = all.filter((m) => !keep.has(m));
    // loi « Taille des armées » : petites armées = seuls les meilleurs partent, les autres gardent les villages
    if (laws.army < 1 && army.length > 2) army = army.sort((a, b) => g.kingdoms.score(b) - g.kingdoms.score(a)).slice(0, Math.max(2, Math.ceil(army.length * laws.army)));
    // trop peu de guerriers : le souverain prend lui-même la tête de l'armée
    const king = k.king;
    if (army.length < 2 && king && king.alive && king.role === 'soldier' && !king.raid && !king.duel && king.hp > king.maxHp * 0.6) army.push(king);
    if (army.length < 2) return;
    let target = null, bd = Infinity;
    for (const s of enemy.settlements) {
      if (s.dead || !g.navy.reaches(k, s.x, s.y)) continue; // au-delà de la mer : il faut un port
      const d = Math.hypot(s.x - k.capital.x, s.y - k.capital.y);
      if (d < bd) { bd = d; target = s; }
    }
    if (!target) return;
    const captain = army.slice().sort((a, b) => g.kingdoms.score(b) - g.kingdoms.score(a))[0];
    // au-delà de la mer : la traversée allonge la campagne
    const N = g.navy, sea = N.isleAt(target.x, target.y) !== N.isleAt(k.capital.x, k.capital.y);
    const c = { kind: 'war', k, enemy, target, t: CAMPAIGN * (sea ? 1.8 : 1), taken: 0, party: army, captain, hold: 0, sea };
    for (const u of army) { u.raid = c; u.target = null; }
    // les esclavagistes poussent leurs esclaves devant eux (pas ceux du peuple d'en face)
    let fodder = 0;
    if ((SLAVER[k.type.id] || 0) >= FODDER) {
      const slaves = k.slaves().filter((m) => m.alive && m.ageGroup === 'adult' && !m.runTo && m.slave.origin !== enemy.faction && m.hp > m.maxHp * 0.3);
      for (const m of slaves.slice(0, army.length)) {
        g.work.release(m);
        m.front = c; m.raid = c; m.target = null;
        c.party.push(m);
        fodder++;
      }
    }
    k.marchCd = g.time + CAMPAIGN + 30;
    this.emit('march', { k, enemy, target, u: captain, n: army.length, fodder });
    if (fodder) g.effects.text(captain.sx, captain.sy - 44, pick(['En avant, chiens !', 'Les esclaves devant !', 'Marchez ou crevez !']), '#ff8a6a');
  }

  updateCampaign(c, step) {
    const g = this.game, T = c.target;
    const alive = c.party.filter((u) => u.alive && u.raid === c);
    const K = g.kingdoms;
    const end = () => {
      for (const u of c.party) if (u.raid === c) { u.raid = null; u.front = null; u.siegeOn = null; }
      if (T.siege && !g.units.some((u) => u.raid && u.raid !== c && u.raid.target === T)) K.setGates(T, false);
    };
    if (T.dead) T.betrayed = false;
    if (T.dead || T.kingdom !== c.enemy || !this.atWar(c.k, c.enemy) || c.t <= 0 || !alive.length) {
      if (!c.over && !T.dead && T.kingdom === c.enemy && this.atWar(c.k, c.enemy)) this.emit('retreat', { k: c.k, target: T, u: c.captain });
      c.over = true;
      end();
      return;
    }
    // l'armée approche : un village fortifié ferme ses portes
    const near = alive.filter((u) => Math.hypot(u.x - T.x, u.y - T.y) < (T.walls ? T.walls.R + 7 : 0)).length;
    if (T.walls && near && !T.siege && !T.betrayed && T.walls.ring.some((r) => r.gate)) {
      K.setGates(T, true);
      if (T.walls.sealed) this.emit('siege', { k: c.k, c: T, u: c.captain });
    }
    // le village tombe quand plus aucun de ses guerriers ne le défend et que nous y sommes
    const defs = [...T.members].filter((m) => m.alive && !m.ko && !m.escaping && !m.runTo && m.role === 'soldier' && Math.hypot(m.x - T.x, m.y - T.y) < T.radius + 3);
    const defenders = defs.length;
    // trahisons : quand tout semble perdu, un lâche passe à l'ennemi ; un traître ouvre les portes
    if (near || alive.some((u) => Math.hypot(u.x - T.x, u.y - T.y) < T.radius + 4)) {
      const odds = alive.length / Math.max(1, defenders);
      if (odds >= 2) for (const m of defs) {
        if (m === c.enemy.king || m.ruler || !['coward', 'careful'].includes(m.persona.temper)) continue;
        if (Math.random() < 0.006 * step * odds) { this.defect(m, c); break; }
      }
      if (T.siege && T.walls.sealed && !T.betrayed && odds >= 1.5 && Math.random() < 0.004 * step) {
        const traitor = [...T.members].find((m) => m.alive && !m.slave && m.ageGroup === 'adult' && m !== c.enemy.king && ['coward', 'cruel'].includes(m.persona.temper));
        if (traitor) {
          T.betrayed = true;
          K.setGates(T, false);
          g.effects.text(traitor.sx, traitor.sy - 42, 'Ouvrez les portes…', '#c8a0ff');
          this.emit('gates', { u: traitor, c: T, k: c.k });
        }
      }
    }
    const inside = alive.filter((u) => Math.hypot(u.x - T.x, u.y - T.y) < 3.5).length;
    c.hold = !defenders && inside ? c.hold + step : 0;
    if (c.hold >= CONQUER) { this.conquer(T, c.k, c.captain); c.over = true; end(); }
  }

  // Un guerrier change de camp en pleine bataille : il rejoint l'armée qui l'assiège.
  defect(m, c) {
    const g = this.game, old = m.home, k = c.k;
    if (old) old.members.delete(m);
    m.home = k.capital;
    k.capital.members.add(m);
    m.faction = k.faction;
    m.target = null; m.lastAttacker = null; m.fleeing = false;
    m.raid = c;
    c.party.push(m);
    m.traitor = true;
    m.refreshLook();
    g.nemesis.checkEpithet(m);
    g.effects.text(m.sx, m.sy - 42, pick(['Je me rends ! Je suis avec vous !', 'Je change de camp !', 'Pitié… je combats pour vous !']), '#c8a0ff');
    this.emit('treason', { u: m, from: old && old.kingdom, k });
  }

  // ---------------------------------------------------------------- conquête
  conquer(c, k, by) {
    const g = this.game, old = c.kingdom;
    old.settlements = old.settlements.filter((s) => s !== c);
    k.settlements.push(c);
    c.kingdom = k;
    c.chief = null;
    c.betrayed = false;
    if (c.siege) g.kingdoms.setGates(c, false);
    if (old.king && old.king.home === c) { old.king.ruler = null; old.king.refreshVariant(); old.king = null; }
    // les esclaves du village : ceux du peuple vainqueur sont libérés (ils restent, libres)
    for (const m of [...c.members]) {
      if (!m.alive || !m.slave) continue;
      if (m.slave.origin === k.faction) { g.slavery.free(m, 'liberated', by); m.runTo = null; m.home = c; c.members.add(m); }
      else { m.slave.master = c; m.faction = k.faction; } // ils changent de maître
    }
    // les vaincus d'un autre peuple : les esclavagistes en enchaînent une partie
    const taste = SLAVER[k.type.id] || 0;
    if (by && by.alive) for (const m of [...c.members]) {
      if (!m.alive || m.slave || m.role === 'soldier' || m.type.faction === k.faction) continue;
      if (Math.random() < taste * 0.6) { g.work.release(m); g.slavery.capture(by, m); }
    }
    // les guerriers vaincus d'un autre peuple ne ploient pas tous le genou : certains prennent le maquis
    for (const m of [...c.members]) {
      if (!m.alive || m.role !== 'soldier' || m.slave || m.type.faction === k.faction || m.ruler) continue;
      if (['brave', 'cruel', 'berserk'].includes(m.persona.temper) && Math.random() < 0.4) g.bands.exile(m, 'conquest');
    }
    g.world.ownerVersion++;
    g.nemesis.addRenown(by, 40);
    if (by) { by.deeds.conquests = (by.deeds.conquests || 0) + 1; g.nemesis.checkEpithet(by); }
    const wr = this.rel(k, old);
    if (wr.state === 'war') { if (!wr.taken) wr.taken = {}; wr.taken[k.id] = (wr.taken[k.id] || 0) + 1; }
    this.emit('conquest', { c, k, old, u: by });
    if (!old.settlements.length) {
      old.fallen = true;
      this.emit('absorbed', { k, old });
    } else if (old.capital === c) old.capital = old.settlements[0];
  }

  // ---------------------------------------------------------------- politique interne
  politics() {
    const g = this.game, Y = g.clock.year;
    for (const k of g.kingdoms.alive) {
      // capitaines : les guerriers les plus en vue
      k.captains = k.members().filter((m) => m.role === 'soldier' && m !== k.king).sort((a, b) => g.kingdoms.score(b) - g.kingdoms.score(a)).slice(0, 3);
      // duel pour le trône
      const king = k.king;
      if (king && king.alive && king.role === 'soldier' && !king.duel) {
        // (l'ambitieux qui rêve de la couronne n'attend pas d'être bien plus renommé)
        const A = g.ambitions, crave = (m) => A.wants(m, 'crown');
        const rival = k.members().find((m) => m.role === 'soldier' && m !== king && crave(m) && m.alive && !m.duel && !m.raid && (m.renown > king.renown + 5 || m.level >= king.level + 1))
          || k.captains.find((m) => ['brave', 'berserk', 'cruel'].includes(m.persona.temper) && (m.renown > king.renown + 25 || m.level >= king.level + 2));
        if (rival && Math.random() < 0.35) {
          rival.duel = king; king.duel = rival; rival.duelT = king.duelT = 45;
          rival.target = king; king.target = rival;
          g.effects.text(rival.sx, rival.sy - 42, pick([`${king.name} ! Ce trône est à moi.`, 'Je te défie !', 'Bats-toi, si tu es roi !']), '#ffb070');
          this.emit('duel', { k, u: rival, king });
        }
      }
      // complot : un ambitieux (ou un lâche rancunier) poignarde le souverain
      if (king && king.alive && !king.ko && !king.duel) {
        const losing = this.relationsOf(k).some((r) => r.state === 'war' && r.attacker !== k && r.losses > 4);
        const p = 0.05 + (king.persona.temper === 'cruel' ? 0.06 : 0) + (losing ? 0.05 : 0);
        const plotters = k.members().filter((m) => m !== king && m.alive && !m.ko && m.ageGroup === 'adult' && !m.raid && ['cruel', 'coward'].includes(m.persona.temper)
          && (k.captains.includes(m) || k.settlements.some((s) => s.chief === m) || g.ambitions.wants(m, 'crown')));
        if (plotters.length && Math.random() < p) this.assassinate(pick(plotters), king, k);
      }
      // sécession d'un village lointain et peuplé
      if (k.settlements.length >= 3) {
        for (const c of k.settlements) {
          if (c === k.capital || c.population < 6) continue;
          const far = Math.hypot(c.x - k.capital.x, c.y - k.capital.y);
          const foreign = c.chief && c.chief.type.faction !== k.faction;
          if (far > 18 && Math.random() < 0.04 + 0.04 * (k.settlements.length - 3) + (foreign ? 0.15 : 0)) { this.secede(c, k); break; }
        }
      }
    }
  }

  assassinate(m, king, k) {
    const g = this.game;
    // il se glisse auprès du souverain, la nuit venue
    g.effects.smoke(m.sx, m.sy);
    m.x = king.x + 0.6; m.y = king.y + 0.3;
    g.world.clampEntity(m);
    g.effects.smoke(m.sx, m.sy);
    m.face(king.x - m.x, king.y - m.y);
    const odds = 0.55 + (m.level > king.level ? 0.15 : 0) - (king.persona.temper === 'careful' ? 0.15 : 0) - Math.min(0.2, renownTier(king) * 0.07);
    if (Math.random() < odds) {
      g.effects.text(king.sx, king.sy - 46, 'Une lame dans l\'ombre…', '#c8a0ff', true);
      // ses enfants n'oublieront pas
      for (const ch of king.children || []) if (ch.alive && ch.ageGroup !== 'child' && ch !== m) ch.nemesis = m;
      m.plotOn = k;
      m.deeds.regicides = (m.deeds.regicides || 0) + 1;
      this.emit('assassin', { k, u: m, king });
      g.combat.kill(king, m, { noKO: true });
      m.plotOn = null;
    } else {
      g.effects.text(m.sx, m.sy - 46, 'Gardes ! Un traître !', '#ff8a6a', true);
      this.emit('assassin_fail', { k, u: m, king });
      g.combat.kill(m, king, { noKO: true, executed: true });
    }
  }

  secede(c, old) {
    const g = this.game;
    old.settlements = old.settlements.filter((s) => s !== c);
    const k = new Kingdom(c.type, c, g.kingdoms.alive.map((x) => x.color));
    k.founded = g.clock.year;
    c.kingdom = k;
    g.kingdoms.list.push(k);
    if (c.chief && c.chief.alive) g.kingdoms.setRuler(k, c.chief);
    // le royaume né de la sécession connaît son ancien maître et tout ce qu'il connaissait
    k.known = new Set([old, ...(old.known || [])].filter((o) => o !== k));
    g.contacts.learn(old, k, 'border', null, true);
    const r = this.rel(k, old);
    r.opinion = -40;
    g.world.ownerVersion++;
    this.emit('secession', { k, old, c, u: k.king });
    if (Math.random() < 0.5) this.declare(old, k, r);
  }
}
