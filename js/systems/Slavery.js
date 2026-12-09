import { rand, pick } from '../core/rng.js';
import { rollJob } from '../entities/jobs.js';
import { laws } from '../core/laws.js';

// L'esclavage (conception §6).
//  - Capture : un vaincu K.O. peut être enchaîné au lieu d'être achevé ou épargné (surtout par
//    les orcs, les gobelins et les cruels). Il change de camp : il prend la faction de son
//    maître (personne ne le frappe), garde son peuple, son nom, sa mémoire.
//  - Chasses aux esclaves : les villages esclavagistes envoient chaque année quelques soldats
//    capturer des villageois chez un voisin d'un autre peuple.
//  - Travail forcé : mine, bois, chantiers ; chaînes et haillons, il marche moins vite.
//  - Destins, chaque année : soumission (il rejoint le royaume, qui devient mixte), évasion
//    (il rentre chez les siens avec une rancune), révolte (les esclaves d'un village se
//    soulèvent ensemble). Des soldats de son peuple qui passent tout près le libèrent.
//  - Un ancien esclave qui tue ses anciens maîtres devient « Briseur de chaînes ».
//
// Goût pour l'esclavage de chaque peuple (capture d'un vaincu, chasses aux esclaves).
export const SLAVER = { orc: 0.6, goblin: 0.55, samurai: 0.18, knight: 0.12, bear: 0.08, roman: 0.4, ottoman: 0.35, viking: 0.45, elf: 0.03, dwarf: 0.1, lizard: 0.3, egypt: 0.6, mongol: 0.35, undead: 0, demon: 0.1, insect: 0.25 };
const TEMPER_CAPTURE = { cruel: 0.2, berserk: -0.1, calm: 0.05, careful: 0.05, brave: 0, coward: 0 };
// Résistance à la soumission selon le tempérament (par an)
const SUBMIT = { coward: 0.32, calm: 0.26, careful: 0.2, cruel: 0.14, brave: 0.1, berserk: 0.06 };
const ESCAPE = { brave: 0.16, berserk: 0.2, careful: 0.1, cruel: 0.12, calm: 0.06, coward: 0.05 };
const FORCED = ['miner', 'miner', 'lumberjack', 'lumberjack', 'builder'];
const RAID_TIME = 50;

export class Slavery {
  constructor(game) {
    this.game = game;
    this.t = 0;
    game.bus.on('newYear', () => this.year());
    game.bus.on('death', ({ victim, killer }) => this.onDeath(victim, killer));
  }

  emit(kind, data) { this.game.bus.emit('slave', { kind, ...data }); }

  get slaves() { return this.game.units.filter((u) => u.slave && u.alive); }

  // ---------------------------------------------------------------- capture
  // Le vainqueur a-t-il envie d'enchaîner son vaincu ?
  wantsCapture(a, t) {
    if (!laws.slavery) return false;
    const c = a.home;
    if (!c || c.dead || !c.kingdom || t.ruler || t.queen || t.type.id === a.type.id && t.home && t.home.kingdom === c.kingdom) return false;
    let p = (SLAVER[a.type.id] ?? 0.1) + (TEMPER_CAPTURE[a.persona.temper] || 0);
    if (a.raid && a.raid.kind !== 'war') p += 0.35; // c'est pour ça qu'il est venu
    if (t.isCivilian) p += 0.1;            // un villageois se capture mieux qu'un guerrier
    if (a.nemesis === t) p = 0;
    return Math.random() < p;
  }

  capture(a, t) {
    const g = this.game, master = a.home;
    if (!master || master.dead) return;
    t.ko = false;
    t.alive = true;
    t.escaping = false;
    t.pendingKO = null;
    t.target = null;
    t.raid = null;
    if (t.ruler) { t.ruler.king = null; t.ruler = null; }
    const from = t.home;
    if (from) from.members.delete(t);
    t.slave = { master, by: a, since: g.clock.year, at: g.time, submission: t.ageGroup === 'child' ? 0.4 : 0.05, origin: t.faction, from, wasSoldier: t.role === 'soldier' };
    t.faction = master.faction;
    t.role = 'slave';
    t.job = t.ageGroup === 'adult' ? pick(FORCED) : 'gatherer';
    t.home = master;
    master.members.add(t);
    g.work.release(t);
    t.setLevel(t.level);
    t.hp = Math.max(1, Math.round(t.maxHp * 0.4));
    t.refreshVariant();
    t.state = 'idle';
    t.setAnim('idle', true);
    g.nemesis.remember(t, 'enslaved_by', a);
    g.nemesis.remember(a, 'enslaved', t);
    g.nemesis.addRenown(a, 6);
    a.deeds.captures = (a.deeds.captures || 0) + 1;
    g.nemesis.checkEpithet(a);
    if (a.raid) a.raid.taken++;
    g.effects.text(a.sx, a.sy - 42, pick(['Aux fers !', 'Tu travailleras pour nous.', 'Enchaînez-le !', 'À genoux, esclave.']), '#d8c39a');
    g.effects.bits(t.sx, t.sy - 12, ['#474d58', '#9aa1ae', '#6c7380'], 8);
    this.emit('capture', { a, t, c: master });
  }

  // ---------------------------------------------------------------- libérations
  // Rend sa liberté (et sa faction) à un esclave ; il rentre chez les siens.
  free(u, why, by = null) {
    const g = this.game, s = u.slave;
    if (!s) return;
    s.master.members.delete(u);
    u.formerSlave = { kingdom: s.master.kingdom, place: s.master.place, by: s.by };
    u.slave = null;
    u.front = null;
    if (u.raid && u.raid.kind === 'war') u.raid = null;
    u.faction = s.origin;
    u.role = s.wasSoldier ? 'soldier' : 'civilian';
    if (u.role === 'civilian') u.job = u.ageGroup === 'adult' ? rollJob() : null;
    g.work.release(u);
    u.setLoad(null);
    u.setLevel(u.level);
    u.refreshVariant();
    u.home = null;
    // il rentre au village d'où on l'a arraché, sinon il s'enfuit loin et refait sa vie
    const back = s.from && !s.from.dead ? s.from : g.camps.find((c) => !c.dead && c.faction === u.faction);
    if (back) u.runTo = { x: back.x, y: back.y, camp: back, t: 60 };
    else {
      const a = rand(0, Math.PI * 2);
      const spot = g.world.nearestWalkable(s.master.x + Math.cos(a) * 18, s.master.y + Math.sin(a) * 18, 6);
      u.runTo = spot ? { x: spot.x, y: spot.y, t: 40 } : null;
    }
    // une rancune tenace envers celui qui l'a enchaîné
    if (why !== 'abandon' && s.by && s.by.alive && !s.by.remove && u.role === 'soldier') u.nemesis = s.by;
    g.nemesis.remember(u, why === 'liberated' ? 'freed_by' : 'escaped', by || s.by || u);
    if (why !== 'revolt') this.emit(why, { u, by, c: s.master }); // la révolte est annoncée une fois
  }

  // Soumis : il rejoint le royaume de ses maîtres (royaume mixte).
  submit(u) {
    const s = u.slave;
    if (!s) return;
    u.slave = null;
    u.converted = s.origin;
    u.role = 'civilian';
    u.job = rollJob();
    u.setLevel(u.level);
    u.refreshVariant();
    this.game.nemesis.remember(u, 'submitted', u);
    this.emit('submit', { u, c: s.master });
  }

  // Les esclaves d'un village se soulèvent ensemble : ils reprennent les armes contre leurs maîtres.
  revolt(c, slaves) {
    for (const u of slaves) {
      const s = u.slave;
      this.free(u, 'revolt');
      u.runTo = null;
      u.role = 'soldier';
      u.setLevel(Math.max(1, u.level));
      u.hp = u.maxHp;
      u.deeds.revolts = (u.deeds.revolts || 0) + 1;
      this.game.nemesis.checkEpithet(u);
      u.home = s.from && !s.from.dead ? s.from : null;
      u.rebel = { camp: c, t: 40 }; // ils frappent leurs maîtres avant de rentrer
      this.game.effects.text(u.sx, u.sy - 40, pick(['Brisons nos chaînes !', 'Liberté !', 'Plus jamais !']), '#ffb070');
    }
    this.emit('revolt', { c, n: slaves.length, u: slaves[0] });
  }

  // ---------------------------------------------------------------- boucle
  update(dt) {
    this.t += dt;
    if (this.t < 0.5) return;
    const step = this.t;
    this.t = 0;
    const g = this.game, raids = new Set();
    for (const u of g.units) if (u.raid) raids.add(u.raid);
    for (const r of raids) r.t -= step; // une fois par chasse (pas une fois par chasseur)
    for (const u of g.units) {
      if (u.rebel) { u.rebel.t -= step; if (u.rebel.t <= 0) u.rebel = null; }
      if (u.raid) this.updateRaid(u);
      if (!u.slave || !u.alive) continue;
      const s = u.slave;
      // maîtres disparus : il est libre
      if (s.master.dead) { this.free(u, 'abandon'); continue; }
      // des soldats de son peuple tout près : ils brisent ses chaînes
      for (const o of g.grid.query(u.x, u.y, 2.5)) {
        if (o.alive && o.role === 'soldier' && o.faction === s.origin && Math.hypot(o.x - u.x, o.y - u.y) < 2.5) {
          g.effects.bits(u.sx, u.sy - 12, ['#474d58', '#9aa1ae', '#ffe07a'], 12);
          this.free(u, 'liberated', o);
          g.nemesis.addRenown(o, 8);
          break;
        }
      }
    }
  }

  // Un an passe : soumissions, évasions, révoltes ; et les esclavagistes partent en chasse.
  year() {
    const g = this.game;
    const byCamp = new Map();
    for (const u of g.units) {
      if (!u.slave || !u.alive) continue;
      const s = u.slave, T = u.persona.temper;
      if (g.time - s.at < 45) continue; // capturé il y a peu : le temps de comprendre son sort
      const longs = g.ambitions.wants(u, 'freedom'); // il ne rêve que de liberté : il plie moins, s'évade plus
      s.submission += ((SUBMIT[T] ?? 0.15) * rand(0.6, 1.4) + (u.ageGroup === 'child' ? 0.25 : 0)) * (longs ? 0.5 : 1);
      if (s.submission >= 1) { this.submit(u); continue; }
      if (u.ageGroup === 'adult' && Math.random() < (ESCAPE[T] ?? 0.1) + u.level * 0.015 + (u.renown > 40 ? 0.08 : 0) + (longs ? 0.12 : 0)) {
        this.free(u, 'escape');
        continue;
      }
      if (!byCamp.has(s.master)) byCamp.set(s.master, []);
      byCamp.get(s.master).push(u);
    }
    for (const [c, list] of byCamp) {
      const adults = list.filter((u) => u.ageGroup === 'adult' && u.slave.submission < 0.6);
      const guards = [...c.members].filter((m) => m.alive && m.role === 'soldier').length;
      if (adults.length >= 3 && adults.length >= guards && Math.random() < 0.35) this.revolt(c, adults);
    }
    for (const c of g.camps) this.maybeRaid(c);
  }

  // ---------------------------------------------------------------- chasses aux esclaves
  maybeRaid(c, force = false) {
    const g = this.game;
    if (c.dead || !c.kingdom || (!force && c.raidCd > g.time) || !laws.slavery) return;
    const taste = SLAVER[c.type.id] ?? 0.1;
    if (!force && Math.random() > taste * 0.6) return;
    const soldiers = [...c.members].filter((m) => m.alive && m.role === 'soldier' && !m.raid && !m.queen && m.hp > m.maxHp * 0.6);
    if (soldiers.length < 2) return;
    let target = null, bd = 34;
    for (const o of g.camps) {
      // un village d'un autre royaume : d'un autre peuple, ou du même si l'on est en guerre
      if (o.dead || !o.kingdom || o.kingdom === c.kingdom) continue;
      const st = g.diplomacy.rel(c.kingdom, o.kingdom).state;
      if (st === 'alliance' || (o.faction === c.faction && st !== 'war')) continue;
      if (!g.contacts.linked(c.kingdom, o.kingdom) || !g.navy.canSail(c.kingdom, g.navy.isleAt(c.x, c.y), o.x, o.y)) continue;
      const d = Math.hypot(o.x - c.x, o.y - c.y);
      if (d < bd) { bd = d; target = o; }
    }
    if (!target) return;
    const party = soldiers.sort((a, b) => b.level - a.level).slice(0, Math.min(4, soldiers.length - (soldiers.length >= 3 ? 1 : 0)));
    const raid = { from: c, target, t: RAID_TIME, taken: 0, party };
    for (const u of party) { u.raid = raid; u.target = null; }
    c.raidCd = g.time + 60;
    this.emit('raid', { c, target, u: party[0], n: party.length });
  }

  updateRaid(u) {
    const r = u.raid;
    if (r.kind === 'war') return; // campagnes de guerre : systems/Diplomacy.js
    const pil = r.kind === 'pillage'; // raid viking (systems/Peoples.js) : butin d'abord, esclaves en plus
    // fin de la chasse : temps écoulé, prises suffisantes, cible disparue, ou trop blessé
    if (r.t <= 0 || r.taken >= (pil ? 6 : 3) || (pil && r.loot >= r.goal) || r.target.dead || !u.alive || u.hp < u.maxHp * 0.35) {
      if (!r.over) { r.over = true; if (pil) this.game.peoples.pillageOver(r); else if (r.taken && r.kind !== 'hunt') this.emit('raidback', { c: r.from, target: r.target, n: r.taken, u }); }
      u.raid = null;
    }
  }

  // ---------------------------------------------------------------- briseur de chaînes
  onDeath(victim, killer) {
    if (!killer || !killer.formerSlave) return;
    const k = killer.formerSlave.kingdom;
    if (!victim.home || victim.home.kingdom !== k) return;
    killer.deeds.chainKills = (killer.deeds.chainKills || 0) + 1;
    this.game.nemesis.addRenown(killer, 12);
    const before = killer.epithet;
    this.game.nemesis.checkEpithet(killer);
    if (killer.epithet !== before && killer.deeds.chainKills >= 3) this.emit('breaker', { u: killer, k });
  }
}
