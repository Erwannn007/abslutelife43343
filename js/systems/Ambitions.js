import { pick, rand } from '../core/rng.js';
import { JOBS } from '../entities/jobs.js';
import { renownTier } from './Nemesis.js';

// Ambitions personnelles : un rêve qui guide une vie.
// Chaque adulte peut nourrir une ambition (`u.ambition = { kind, since, target?, tries }`),
// tirée selon son tempérament, son rang et sa situation. Elle pèse sur les décisions des
// autres systèmes (qui défie le roi, qui part fonder une colonie, qui s'évade, qui se marie,
// quel roi déclare la guerre…) ; elle se réalise (chronique, renommée, nouveau rêve), ou elle
// se heurte au temps : la frustration pousse aux grands gestes (complot, sécession, départ au
// loin, adoption d'un orphelin), ou s'éteint dans l'amertume.
// Hooks : `wants(u, kind)` est lu par Diplomacy (duels, complots, campagnes, guerres),
// Kingdoms (chefs, colonies), Slavery (évasions), Social (cour), Population (naissances), Work
// (chefs-d'œuvre : `u.deeds.work`).
const FRUSTRATION = 7;      // années avant de forcer le destin
const MASTER_AT = 45;       // charges rapportées pour devenir maître de son métier

// Registre des ambitions. weight(u) : envie (0 = impossible) ; done(u) : réalisée ?
// label(u) : texte de la fiche ; frustrated(u) : le grand geste quand le temps presse.
export const AMBITIONS = {
  crown: {
    label: () => 'Porter la couronne',
    weight: (u) => (u.role !== 'soldier' || u.ruler || !u.home || !u.home.kingdom ? 0
      : ({ cruel: 3, berserk: 2.5, brave: 2, coward: 0.6, careful: 0.5, calm: 0.3 }[u.persona.temper] || 1) * (u.parents.some((p) => p.ruler) ? 2 : 1) * (1 + u.level * 0.15)),
    done: (u) => !!u.ruler,
  },
  glory: {
    label: () => 'Devenir une légende',
    weight: (u) => (u.role !== 'soldier' ? 0 : ({ brave: 3, berserk: 2.5, cruel: 1.5, calm: 1, careful: 0.6, coward: 0.2 }[u.persona.temper] || 1)),
    done: (u) => renownTier(u) >= 3 || !!u.epithet,
  },
  chief: {
    label: (u) => `Devenir chef${u.persona.sex === 'female' ? 'fe' : ''} du village`,
    weight: (u) => (u.role !== 'civilian' || !u.home || u.home.chief === u ? 0 : ({ careful: 2, calm: 2, brave: 1.5, cruel: 1.2 }[u.persona.temper] || 0.6)),
    done: (u) => !!u.home && u.home.chief === u,
  },
  found: {
    label: () => 'Fonder son propre village',
    weight: (u) => (u.role !== 'civilian' || !u.home || u.slave ? 0 : ({ brave: 2.2, careful: 1.5, calm: 1, berserk: 1 }[u.persona.temper] || 0.6) * (u.spouse ? 1.6 : 0.8)),
    done: (u) => !!u.home && u.home.chief === u && u.home !== u.ambition.from && !u.home.dead,
  },
  master: {
    label: (u) => `Devenir ${u.persona.sex === 'female' ? 'maîtresse' : 'maître'} ${JOBS[u.ambition.job] ? JOBS[u.ambition.job].label[u.persona.sex === 'female' ? 1 : 0].toLowerCase() : 'artisan'}`,
    weight: (u) => (u.role !== 'civilian' || !u.job || u.job === 'builder' || u.mastery ? 0 : ({ calm: 2.5, careful: 2.5, coward: 1.5, brave: 1 }[u.persona.temper] || 0.8) * (u.persona.traits.includes('gifted') ? 1.5 : 1)),
    done: (u) => (u.deeds.work || 0) - (u.ambition.start || 0) >= MASTER_AT,
  },
  family: {
    label: () => 'Fonder une grande famille',
    weight: (u) => (u.slave || u.faithfulTo ? 0 : ({ calm: 2, careful: 1.6, coward: 1.6, brave: 1 }[u.persona.temper] || 0.7) * (u.persona.sex === 'female' ? 1.3 : 1)),
    done: (u) => u.children.length >= 5,
  },
  freedom: {
    label: () => 'Recouvrer la liberté',
    weight: (u) => (!u.slave ? 0 : ({ brave: 4, berserk: 4, cruel: 3, careful: 2, calm: 1.2, coward: 1 }[u.persona.temper] || 1) * 3),
    done: (u) => !u.slave,
  },
  conquest: {
    label: (u) => `Conquérir ${u.ambition.target ? u.ambition.target.name : 'ses voisins'}`,
    weight: (u) => (!u.ruler ? 0 : ({ cruel: 3, berserk: 3, brave: 2, careful: 0.4, calm: 0.2, coward: 0.3 }[u.persona.temper] || 1) * 2),
    done: (u) => !!u.ambition.won, // une ville de sa proie prise par son royaume (Diplomacy : 'conquest')
  },
  prosper: {
    label: () => 'Faire prospérer le royaume',
    weight: (u) => (!u.ruler ? 0 : ({ calm: 3, careful: 3, coward: 2, brave: 1 }[u.persona.temper] || 0.5) * 2),
    done: (u) => !!u.ruler && u.ruler.settlements.length >= (u.ambition.goal || 4),
  },
};

const CHANCE = 0.4; // chance par an qu'un adulte sans rêve s'en trouve un

export class Ambitions {
  constructor(game) {
    this.game = game;
    game.bus.on('newYear', () => this.year());
    game.bus.on('death', ({ victim }) => this.onDeath(victim));
    game.bus.on('life', (e) => { if (e.kind === 'oldage') this.onDeath(e.u); });
    // un souverain qui monte sur le trône change de rêve
    // une conquête : le roi qui rêvait de prendre ce royaume-là a gagné
    game.bus.on('war', (e) => {
      if (e.kind !== 'conquest' || !e.k) return;
      const king = e.k.king, a = king && king.ambition;
      if (a && a.kind === 'conquest' && a.target === e.old) { a.won = true; this.check(king); }
    });
    game.bus.on('realm', (e) => { if ((e.kind === 'king' || e.kind === 'succession') && e.u) this.check(e.u, true); });
  }

  emit(kind, data) { this.game.bus.emit('ambition', { kind, ...data }); }

  wants(u, kind) { return !!u && !!u.ambition && u.ambition.kind === kind; }

  // ---------------------------------------------------------------- choix d'un rêve
  roll(u) {
    const list = [];
    let sum = 0;
    for (const [k, A] of Object.entries(AMBITIONS)) {
      if (u.achieved && u.achieved.includes(k)) continue;
      const w = A.weight(u);
      if (w > 0) { list.push([k, w]); sum += w; }
    }
    if (!sum) return null;
    let r = Math.random() * sum;
    for (const [k, w] of list) if ((r -= w) <= 0) return k;
    return list[0][0];
  }

  give(u, kind) {
    const g = this.game, a = { kind, since: g.clock.year, tries: 0 };
    if (kind === 'master') { a.job = u.job; a.start = u.deeds.work || 0; }
    if (kind === 'found') a.from = u.home;
    if (kind === 'prosper') a.goal = Math.max(3, (u.ruler ? u.ruler.settlements.length : 1) + 2);
    if (kind === 'conquest') {
      const t = this.prey(u.ruler);
      if (!t) return;
      a.target = t;
    }
    u.ambition = a;
  }

  // La proie d'un roi conquérant : le voisin le plus faible à portée.
  prey(k) {
    const g = this.game;
    let best = null, bs = Infinity;
    for (const o of g.kingdoms.alive) {
      if (o === k || !o.capital || !k.capital || !g.contacts.knows(k, o)) continue; // un royaume connu
      if (!g.navy.reaches(k, o.capital.x, o.capital.y)) continue; // et qu'on peut atteindre
      const d = Math.hypot(o.capital.x - k.capital.x, o.capital.y - k.capital.y);
      const s = g.diplomacy.power(o) * 3 + d * 0.3 - (g.diplomacy.rel(k, o).state === 'alliance' ? -50 : 0);
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }

  // ---------------------------------------------------------------- chaque année
  year() {
    const g = this.game;
    for (const u of g.units) {
      if (!u.alive || u.remove || u.ageGroup === 'child') continue;
      this.check(u);
    }
  }

  check(u, reroll = false) {
    const a = u.ambition;
    if (a) {
      const A = AMBITIONS[a.kind];
      if (A.done(u)) { this.fulfil(u); if (!reroll) return; }
      else {
        // un rêve devenu impossible (devenu roi, affranchi, déposé les armes…) s'efface
        const ruling = a.kind === 'conquest' || a.kind === 'prosper';
        const lost = ruling ? !u.ruler || (a.kind === 'conquest' && (!a.target || a.target.fallen || !a.target.capital)) : a.kind !== 'found' && A.weight(u) <= 0;
        if (!lost && !reroll) { this.pursue(u); return; }
        if (!lost && reroll && ruling) return;
        u.ambition = null;
        if (!reroll) return;
      }
    }
    if (u.ageGroup === 'elder' && Math.random() < 0.6) return; // les anciens rêvent moins
    if (Math.random() < (reroll ? 0.8 : CHANCE)) { const k = this.roll(u); if (k) this.give(u, k); }
  }

  fulfil(u) {
    const g = this.game, a = u.ambition;
    const label = AMBITIONS[a.kind].label(u);
    u.ambition = null;
    (u.achieved ||= []).push(a.kind);
    g.nemesis.remember(u, 'dream_done', u);
    g.nemesis.addRenown(u, 20);
    if (a.kind === 'master') {
      u.mastery = a.job;
      g.nemesis.addRenown(u, 10);
    }
    g.effects.sparkle(u.sx, u.sy - 10, ['#ffe07a', '#ffffff', '#e0b23a'], 16);
    g.effects.text(u.sx, u.sy - 42, pick(['Enfin !', 'Mon rêve…', 'J\'y suis arrivé.', 'Ils se souviendront de moi.']), '#ffe07a');
    this.emit('done', { u, what: a.kind, label, years: g.clock.year - a.since });
  }

  // ---------------------------------------------------------------- le temps presse
  pursue(u) {
    const g = this.game, a = u.ambition, years = g.clock.year - a.since;
    if (years < FRUSTRATION || a.tries >= 2) {
      if (years >= FRUSTRATION * 2.2 && u.ageGroup === 'elder') this.giveUp(u);
      return;
    }
    if (Math.random() > 0.35) return;
    a.tries++;
    const T = u.persona.temper;
    switch (a.kind) {
      case 'crown': {
        const k = u.home && u.home.kingdom, king = k && k.king;
        if (!k || !king || !king.alive || king.ko || king.duel || u.duel || u.raid) return;
        if (u.home.chief === u && u.home !== k.capital && Math.random() < 0.6) { // il soulève son village
          this.emit('frustrated', { u, what: 'secede', k });
          g.diplomacy.secede(u.home, k);
          return;
        }
        if (T === 'cruel' || T === 'coward' || T === 'careful') { // une lame dans l'ombre
          this.emit('frustrated', { u, what: 'plot', k, king });
          g.diplomacy.assassinate(u, king, k);
          return;
        }
        if (king.role === 'soldier') { // il défie le souverain
          u.duel = king; king.duel = u; u.duelT = king.duelT = 45;
          u.target = king; king.target = u;
          g.effects.text(u.sx, u.sy - 42, pick(['J\'ai assez attendu !', `${king.name}, ton règne s'achève.`]), '#ffb070');
          g.bus.emit('war', { kind: 'duel', k, u, king });
        }
        return;
      }
      case 'chief': {
        const c = u.home;
        if (!c || !c.chief || c.chief === u || !c.chief.alive) return;
        // l'ambitieux sape l'autorité du chef : les villageois le suivent s'il est mieux aimé
        let pro = 0, con = 0;
        for (const m of c.members) if (m.alive && m !== u && m !== c.chief && m.ageGroup !== 'child') {
          const a1 = g.social.opinion(m, u), a2 = g.social.opinion(m, c.chief);
          if (a1 > a2) pro++; else if (a2 > a1) con++;
        }
        const old = c.chief;
        if (pro > con && c.kingdom && c.kingdom.king !== old) {
          c.chief = u;
          g.social.shift(old, u, -60);
          g.nemesis.remember(old, 'ousted_by', u);
          this.emit('frustrated', { u, what: 'oust', old, c });
        }
        return;
      }
      case 'found': {
        if (u.home && u.home.chief !== u) this.setOff(u);
        return;
      }
      case 'family': {
        if (u.children.length >= 2) return;
        // pas d'enfant à soi : il recueille un orphelin du village
        const c = u.home;
        const orphan = c && [...c.members].find((m) => m.alive && m.ageGroup === 'child' && !m.adoptedBy && m.parents.every((p) => !p.alive) && !m.slave);
        if (!orphan) return;
        orphan.adoptedBy = u;
        u.children.push(orphan);
        if (u.spouse && u.spouse.alive) { u.spouse.children.push(orphan); g.social.shift(u.spouse, orphan, 60); }
        g.social.shift(u, orphan, 80);
        g.social.shift(orphan, u, 70);
        g.nemesis.remember(u, 'adopted', orphan);
        g.effects.heart(u.sx, u.sy, '#ffb0c8', 28);
        this.emit('frustrated', { u, what: 'adopt', o: orphan });
        return;
      }
      case 'glory': {
        // il part seul chercher la gloire : il provoque le plus renommé des ennemis proches
        if (u.nemesis || u.raid || u.duel) return;
        const near = g.grid.query(u.x, u.y, 18, []);
        let best = null, br = renownTier(u);
        for (const o of near) if (o.alive && o.role === 'soldier' && g.diplomacy.hostile(u, o) && o.renown > (best ? best.renown : u.renown)) best = o;
        if (!best || renownTier(best) < br) return;
        u.nemesis = best;
        g.effects.text(u.sx, u.sy - 42, pick([`${best.name} ! Ta tête fera ma gloire.`, 'Affronte-moi !']), '#ffb070');
        this.emit('frustrated', { u, what: 'challenge', o: best });
        return;
      }
      case 'conquest': {
        const k = u.ruler, t = a.target;
        if (!k || !t || t.fallen) return;
        const r = g.diplomacy.rel(k, t);
        if (r.state !== 'war') { r.opinion = Math.max(-100, r.opinion - 30); g.diplomacy.declare(k, t, r); this.emit('frustrated', { u, what: 'war', k, t }); }
        return;
      }
      default:
    }
  }

  giveUp(u) {
    const g = this.game, a = u.ambition, label = AMBITIONS[a.kind].label(u);
    u.ambition = null;
    (u.regrets ||= []).push(a.kind);
    g.nemesis.remember(u, 'dream_lost', u);
    this.emit('giveup', { u, what: a.kind, label });
  }

  // Il quitte son village avec les siens pour en fonder un à lui, loin de tout.
  setOff(u) {
    const g = this.game, w = g.world, c = u.home;
    if (!c || u.runTo || u.ruler) return;
    let spot = null;
    for (let i = 0; i < 60 && !spot; i++) {
      const ang = rand(0, Math.PI * 2), d = rand(14, 28), x = c.x + Math.cos(ang) * d, y = c.y + Math.sin(ang) * d;
      if (x < 4 || y < 4 || x > w.w - 4 || y > w.h - 4 || !w.walkable(x, y)) continue;
      if (g.camps.some((o) => !o.dead && Math.hypot(o.x - x, o.y - y) < 13)) continue;
      spot = { x, y };
    }
    if (!spot) return;
    const band = [u];
    if (u.spouse && u.spouse.alive && u.spouse.home === c && !u.spouse.ruler && !u.spouse.slave && u.spouse.role === 'civilian') band.push(u.spouse);
    for (const ch of u.children) if (ch.alive && ch.home === c && ch.ageGroup === 'child' && band.length < 5) band.push(ch);
    for (const m of band) {
      c.members.delete(m);
      if (c.chief === m) c.chief = null;
      m.home = null;
      g.work.release(m);
      m.raid = null;
      m.runTo = { x: spot.x + rand(-0.8, 0.8), y: spot.y + rand(-0.8, 0.8), t: 90, ...(m === u ? { found: true } : { follow: u }) };
    }
    g.effects.text(u.sx, u.sy - 42, pick(['Je bâtirai mon propre village.', 'Partons, il y a de la place au loin.']), '#ffe08a');
    this.emit('frustrated', { u, what: 'leave', c, n: band.length - 1 });
  }

  // Les colons arrivent (AISystem.runHome) : le chef fonde, les siens le rejoignent.
  arrive(u, lead) {
    const g = this.game;
    if (lead) {
      if (lead.home && !lead.runTo && !lead.home.dead) { u.home = lead.home; lead.home.members.add(u); return; }
      // il attend son chef sur place (s'il est toujours en route)
      if (lead.alive && lead.runTo && lead.runTo.found) { u.runTo = { x: u.x, y: u.y, t: 30, follow: lead }; return; }
    }
    g.assignHome(u, u.ageGroup === 'adult');
    if (u.home && !lead) u.home.chief = u;
  }

  // ---------------------------------------------------------------- une vie qui s'achève
  onDeath(u) {
    const a = u.ambition;
    if (!a || this.game.clock.year - a.since < 4) return;
    this.emit('unfulfilled', { u, what: a.kind, label: AMBITIONS[a.kind].label(u), years: this.game.clock.year - a.since });
  }
}
