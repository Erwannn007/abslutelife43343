import { UNIT_TYPES } from '../entities/unitTypes.js';
import { Unit } from '../entities/Unit.js';
import { Animal } from '../entities/Animal.js';
import { rand } from '../core/rng.js';
import { rollJob } from '../entities/jobs.js';
import { laws } from '../core/laws.js';

// Dons propres à certains peuples :
//  - morts-vivants : ne naissent pas (FERTILITY 0) ; ceux qu'ils tuent se relèvent parmi eux ;
//  - démons : se régénèrent la nuit, brûlent au soleil (sans cycle jour / nuit : rien) ;
//  - cavaliers (`type.riders`, `type.horseFolk` pour les Mongols) : les chevaux domptés du
//    village sont sellés pour les meilleurs guerriers (`u.mount` ↔ `a.rider`) ;
//  - Vikings (`type.raider`) : raids de pillage côtiers et par la mer (`raid.kind = 'pillage'`),
//    butin (`u.booty`) rapporté au village ;
//  - hommes-insectes : une Reine (`u.queen`) pond des œufs à la capitale, puis l'œuf royal d'où
//    naît le Roi (Meruem) ; elle meurt en le mettant au monde (`k.hive`).
// Un passage toutes les 0,5 s (aucune boucle par individu dans du code par individu).
const STEP = 0.5;
const RAISE_DELAY = 2.5;   // secondes avant que le cadavre se relève
const RAISE_MAX = 40;      // relevés en attente au plus
const MOUNT_EVERY = 2;     // les chevaux libres sont attribués toutes les 2 s
const MOUNT_NEAR = 1.6;    // en selle quand le cheval arrive à cette distance
const PILLAGE_EVERY = [55, 95];
const PILLAGE_TIME = 120;  // + 80 s par la mer
const BOOTY_MAX = 8;       // butin qu'un pillard porte au plus
const LOOT = ['gold', 'iron', 'food', 'wool', 'goods', 'wood'];
const EGG_EVERY = 13;      // la reine pond un œuf toutes les 13 s (s'il y a de quoi manger)
const EGG_FOOD = 3;
const ROYAL_AFTER = 8;     // œufs avant l'œuf royal
const ROYAL_TIME = 24;     // gestation de l'œuf royal

export class Peoples {
  constructor(game) {
    this.game = game;
    this.t = 0;
    this.mt = 0;
    this.pt = 0;
    this.raising = [];     // { u (cadavre), by (camp), t }
    this.pending = [];     // chevaux en route vers leur cavalier
    game.bus.on('death', (e) => this.onDeath(e));
    game.bus.on('realm', (e) => { if (e.kind === 'kingdom' && e.k.type.id === 'insect') this.queenFor(e.k); });
  }

  reset() { this.raising.length = 0; this.pending.length = 0; }

  emit(kind, data) { this.game.bus.emit('people', { kind, ...data }); }

  onDeath({ victim, killer }) {
    if (victim && victim.queen) this.queenDied(victim, killer);
    if (!killer || !victim || victim.species || killer.type.id !== 'undead' || victim.type.id === 'undead') return;
    const home = killer.home && !killer.home.dead ? killer.home : null;
    if (!home || this.raising.length >= RAISE_MAX) return;
    // plus le mort-vivant est puissant (nécromancien, liche), plus le mort se relève sûrement
    if (Math.random() > 0.3 + killer.level * 0.08) return;
    this.raising.push({ u: victim, by: home, t: RAISE_DELAY });
  }

  update(dt) {
    const g = this.game;
    for (let i = this.raising.length - 1; i >= 0; i--) {
      const r = this.raising[i];
      if ((r.t -= dt) > 0) continue;
      this.raising.splice(i, 1);
      if (!r.u.remove && !r.u.alive && !r.by.dead) this.raise(r.u, r.by);
    }
    if ((this.mt += dt) >= MOUNT_EVERY) { this.mt = 0; this.mounts(); }
    if ((this.pt += dt) >= 3) { this.pt = 0; if (laws.pillage) this.pillages(); }
    if ((this.t += dt) < STEP) return;
    const step = this.t;
    this.t = 0;
    this.saddle();
    this.hives(step);
    const clock = g.clock;
    const night = clock.dayNight && clock.isNight, sun = clock.dayNight && !night, fx = g.effects;
    for (const u of g.units) {
      if (u.mount && (u.mount.remove || !u.mount.alive || u.mount.rider !== u)) u.mount = null;
      if (!u.alive || u.aboard) continue;
      if (u.raid && u.raid.kind === 'pillage') this.loot(u);
      else if (u.booty && u.home && !u.home.dead && Math.hypot(u.x - u.home.x, u.y - u.home.y) < 4) this.unload(u);
      if (u.type.id !== 'demon' || !clock.dayNight) continue;
      if (night) {
        if (u.hp < u.maxHp) {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.03 * step);
          if (Math.random() < 0.25) fx.sparkle(u.sx, u.sy - 6, ['#ff6a50', '#d02030'], 3);
        }
      } else if (sun && u.hp > u.maxHp * 0.35) {
        // le soleil les ronge, sans les achever : ils attendent la nuit
        u.hp -= u.maxHp * 0.01 * step;
        if (Math.random() < 0.3) fx.ember(u.sx, u.sy - 10, '#ffb347');
      }
    }
  }

  // Le cadavre se relève en squelette au service du village du nécromancien.
  raise(corpse, camp) {
    const g = this.game, type = UNIT_TYPES.undead;
    const u = new Unit(type, corpse.x, corpse.y, Math.max(1, Math.min(3, corpse.level || 1)), { sex: corpse.persona && corpse.persona.sex });
    u.gz = g.world.groundZ(u.x, u.y);
    u.home = camp;
    camp.members.add(u);
    g.kingdoms.giveClan(u);
    g.units.push(u);
    corpse.remove = true;
    g.effects.ring(u.sx || (u.x - u.y) * 16, u.sy || (u.x + u.y) * 8, 18, '#4ae08a', 0.6);
    g.effects.text((u.x - u.y) * 16, (u.x + u.y) * 8 - 30, 'Se relève !', '#7affb0');
    g.bus.emit('spawn', u);
    g.bus.emit('life', { kind: 'raised', u, c: camp, from: corpse });
  }

  // ================================================================ chevaux de selle
  // Les chevaux domptés et libres du village vont à ses guerriers sans monture, les plus
  // gradés d'abord (tous les Mongols ; ailleurs à partir du niveau 3). On garde un étalon et
  // une jument pour les poulains.
  mounts() {
    const g = this.game, F = g.fauna, now = g.time;
    if (!F) return;
    for (const c of g.camps) {
      if (c.dead || !c._horses || !c.type.riders) continue;
      const free = F.herdOf(c).filter((a) => a.alive && a.species === 'horse' && !a.young && !a.rider && !a.mountFor && !a.follow && !(a.heldUntil > now));
      const m = free.findIndex((a) => a.male); if (m >= 0) free.splice(m, 1);
      const f = free.findIndex((a) => !a.male); if (f >= 0) free.splice(f, 1);
      if (!free.length) continue;
      const minLv = c.type.horseFolk ? 1 : 3, riders = [];
      for (const u of c.members) {
        if (!u.alive || u.role !== 'soldier' || u.mount || u.queen || u.aboard || u.level < minLv) continue;
        if (u._horseComing && u._horseComing.mountFor === u) continue;
        riders.push(u);
      }
      riders.sort((a, b) => b.level - a.level);
      for (let i = 0; i < free.length && i < riders.length; i++) {
        const a = free[i], u = riders[i];
        a.mountFor = u; a.follow = u; a.mountT = now + 45; u._horseComing = a;
        F.set(a, 'follow');
        this.pending.push(a);
      }
    }
  }

  // Le cheval arrivé près de son cavalier : en selle.
  saddle() {
    const P = this.pending, now = this.game.time;
    for (let i = P.length - 1; i >= 0; i--) {
      const a = P[i], u = a.mountFor;
      if (!u || !a.alive || a.remove || !u.alive || u.mount || u.aboard || now > a.mountT || a.follow !== u) {
        if (a.mountFor) { if (a.follow === a.mountFor) a.follow = null; a.mountFor = null; }
        P.splice(i, 1);
        continue;
      }
      if (Math.hypot(a.x - u.x, a.y - u.y) < MOUNT_NEAR) { this.mount(u, a); P.splice(i, 1); }
    }
  }

  mount(u, a) {
    const g = this.game;
    a.rider = u; u.mount = a;
    a.mountFor = null; a.follow = null; a.heldUntil = 0; a.vx = a.vy = 0;
    u._horseComing = null;
    g.effects.dust(u.sx, u.sy, 5);
    const k = u.home && u.home.kingdom;
    if (k && !k.cavalry) { k.cavalry = g.clock.year; if (g.mode === 'play') this.emit('cavalry', { k, u }); }
  }

  // Un guerrier d'un peuple cavalier posé par le joueur arrive avec son cheval.
  spawned(u) {
    const g = this.game;
    if (!u.type.horseFolk || u.role !== 'soldier' || !g.fauna) return;
    const a = new Animal('horse', u.x, u.y, { male: Math.random() < 0.6, age: rand(4, 8), camp: u.home || null, herd: u.home ? 0 : g.fauna.herdN++ });
    g.fauna.add(a);
    this.mount(u, a);
  }

  // ================================================================ raids vikings
  pillages() {
    const g = this.game, now = g.time;
    for (const c of g.camps) {
      if (c.dead || !c.kingdom || !c.type.raider) continue;
      if (c._pillT == null) c._pillT = now + rand(15, 45);
      if (c._pillT > now) continue;
      c._pillT = now + rand(PILLAGE_EVERY[0], PILLAGE_EVERY[1]);
      this.pillage(c);
    }
  }

  // Un village au bord de l'eau ?
  coastal(o) {
    const W = this.game.world;
    if (!W.sea) return false;
    for (let dy = -6; dy <= 6; dy += 2) for (let dx = -6; dx <= 6; dx += 2) {
      const x = Math.floor(o.x + dx), y = Math.floor(o.y + dy);
      if (x >= 0 && y >= 0 && x < W.w && y < W.h && W.sea[y * W.w + x]) return true;
    }
    return false;
  }

  // Les drakkars partent : la cible la plus riche et la plus facile, au bord de l'eau ou outre-mer.
  pillage(c, force = false) {
    const g = this.game, k = c.kingdom, N = g.navy, isle = N.isleAt(c.x, c.y);
    const crew = [...c.members].filter((m) => m.alive && m.role === 'soldier' && !m.raid && !m.queen && !m.ruler && !m.aboard && m.hp > m.maxHp * 0.6);
    if (crew.length < (force ? 1 : 3)) return null;
    let best = null, bs = -1e9;
    for (const o of g.camps) {
      if (o.dead || o.kingdom === k) continue;
      if (o.kingdom) {
        const st = g.diplomacy.rel(k, o.kingdom).state;
        if (st === 'alliance' || (o.faction === c.faction && st !== 'war')) continue;
      }
      const d = Math.hypot(o.x - c.x, o.y - c.y), sea = N.isleAt(o.x, o.y) !== isle;
      if (d > 110 || (!sea && d > 50)) continue;
      if (sea && !N.canSail(k, isle, o.x, o.y)) continue;
      const S = o.stock || {}, wealth = (S.gold || 0) * 3 + (S.iron || 0) * 2 + (S.food || 0) + (S.wool || 0) + (S.goods || 0) * 2;
      const sc = Math.min(60, wealth * 0.4) + (this.coastal(o) ? 30 : 0) + (sea ? 12 : 0) - d * 0.7 - (o.walls && o.walls.sealed ? 35 : 0) + rand(0, 15);
      if (sc > bs) { bs = sc; best = o; }
    }
    if (!best) return null;
    const n = Math.max(1, Math.min(8, crew.length - (crew.length >= 5 ? 2 : 1)));
    const party = crew.sort((a, b) => b.level - a.level).slice(0, n);
    const far = N.isleAt(best.x, best.y) !== isle;
    const raid = { from: c, target: best, t: PILLAGE_TIME + (far ? 80 : 0), taken: 0, party, kind: 'pillage', loot: 0, goal: 10 + n * 5, far };
    for (const u of party) { u.raid = raid; u.target = null; }
    if (best.kingdom) g.contacts.meet(k, best.kingdom, 'war');
    this.emit('pillage', { c, target: best, u: party[0], n, far });
    return raid;
  }

  // Sur place : chaque pillard prend dans les réserves du village, et les toits fument.
  loot(u) {
    const r = u.raid, o = r.target, g = this.game, fx = g.effects;
    if (o.dead || Math.hypot(u.x - o.x, u.y - o.y) > 5) return;
    if (!r.sacked) { r.sacked = true; this.emit('sack', { c: r.from, target: o, u }); }
    if (Math.random() < 0.35) {
      const x = o.x + rand(-3, 3), y = o.y + rand(-3, 3), sx = (x - y) * 16, sy = (x + y) * 8 - g.world.groundZ(x, y);
      fx.ember(sx, sy - rand(4, 14), '#ffb347');
      if (Math.random() < 0.4) fx.smoke(sx, sy - 10);
    }
    if (u.target && u.target.alive && Math.hypot(u.target.x - u.x, u.target.y - u.y) < 3) return; // on se bat d'abord
    const B = u.booty || (u.booty = {});
    let have = 0;
    for (const res in B) have += B[res];
    if (have >= BOOTY_MAX || Math.random() > 0.6) return;
    const S = o.stock || {}, res = LOOT.find((x) => (S[x] || 0) >= 1);
    if (!res) { r.loot = Math.max(r.loot, r.goal); return; } // plus rien à prendre
    const n = Math.min(2, Math.floor(S[res]), BOOTY_MAX - have);
    S[res] -= n; B[res] = (B[res] || 0) + n; r.loot += n;
    fx.bits(u.sx, u.sy - 12, res === 'gold' ? ['#ffe07a', '#e0b23a'] : ['#b0851e', '#c8a060'], 4);
  }

  // De retour au village : le butin rejoint les réserves.
  unload(u) {
    const c = u.home, B = u.booty;
    let n = 0;
    for (const res in B) { c.stock[res] = (c.stock[res] || 0) + B[res]; n += B[res]; }
    u.booty = null;
    c._booty = (c._booty || 0) + n;
    if (n) this.game.effects.bits(u.sx, u.sy - 10, ['#ffe07a', '#e0b23a'], 5);
  }

  // Le raid est fini (Slavery.updateRaid) : la chronique en garde le souvenir.
  pillageOver(r) {
    if (!r.sacked && !r.taken) { this.emit('pillage_fail', { c: r.from, target: r.target }); return; }
    this.emit('pillage_back', { c: r.from, target: r.target, loot: r.loot, n: r.taken });
  }

  // ================================================================ la Reine des fourmis
  // k.hive = { queen, eggs, royal (secondes restantes de l'œuf royal), king (né), t }
  queenFor(k) {
    const g = this.game, c = k.capital;
    if (!c || c.dead || (k.hive && (k.hive.king || (k.hive.queen && k.hive.queen.alive)))) return;
    if (k.hive && k.hive.lost) return;
    const p = g.world.nearestWalkable(c.x + 1.6, c.y + 1.2, 3) || { x: c.x, y: c.y };
    const q = new Unit(UNIT_TYPES.insect, p.x, p.y, 6, { sex: 'female' });
    q.queen = true;
    q.name = 'La Reine';
    q.age = 20;
    q.lifespan = 60;
    q.setLevel(6);
    q.hp = q.maxHp;
    q.gz = g.world.groundZ(q.x, q.y);
    q.home = c;
    c.members.add(q);
    g.kingdoms.giveClan(q);
    g.units.push(q);
    k.hive = { queen: q, eggs: 0, royal: 0, king: null, t: EGG_EVERY * 0.5 };
    g.bus.emit('spawn', q);
    this.emit('queen', { k, u: q });
  }

  hives(step) {
    const g = this.game;
    for (const k of g.kingdoms.list) {
      if (k.fallen || k.type.id !== 'insect') continue;
      if (!k.hive) { this.queenFor(k); continue; }
      const h = k.hive, q = h.queen;
      if (!q || !q.alive || q.aboard) continue;
      const c = q.home;
      if (!c || c.dead) continue;
      // l'œuf royal : la reine ne pond plus rien d'autre
      if (h.royal > 0) {
        h.royal -= step;
        if (Math.random() < 0.5) g.effects.sparkle(q.sx - 6, q.sy - 4, ['#b4d4b0', '#ffe07a', '#7aa080'], 2);
        if (h.royal <= 0) this.kingBorn(k, q);
        continue;
      }
      if ((h.t -= step) > 0) continue;
      if ((c.stock.food || 0) < EGG_FOOD) { h.t = 4; continue; } // la ruche a faim
      c.stock.food -= EGG_FOOD;
      h.t = EGG_EVERY * rand(0.8, 1.2);
      h.eggs++;
      if (h.eggs >= ROYAL_AFTER && !h.king) {
        h.royal = ROYAL_TIME;
        g.effects.text(q.sx, q.sy - 30, 'L’œuf royal !', '#ffe07a', true);
        this.emit('royal_egg', { k, u: q });
        continue;
      }
      this.hatch(q, c);
    }
  }

  // Un œuf éclot : un ouvrier, ou un soldat (parfois déjà gradé : les chimères ont des dons).
  hatch(q, c) {
    const g = this.game, type = UNIT_TYPES.insect;
    const p = g.world.nearestWalkable(q.x - 1.2 + rand(-0.6, 0.6), q.y + rand(-0.8, 0.8), 2);
    if (!p) return;
    const soldier = Math.random() < 0.6, lv = soldier ? (Math.random() < 0.15 ? 4 : Math.random() < 0.4 ? 2 : 1) : 1;
    const u = soldier ? new Unit(type, p.x, p.y, lv) : new Unit(type, p.x, p.y, 1, { role: 'civilian', job: rollJob(), age: 16 });
    u.age = 16;
    u.parents = [q];
    u.gz = g.world.groundZ(u.x, u.y);
    u.home = c;
    c.members.add(u);
    g.kingdoms.giveClan(u);
    g.units.push(u);
    g.effects.bits(u.sx, u.sy - 4, ['#f4ecd0', '#d8ccb0'], 6);
    g.bus.emit('spawn', u);
  }

  // Naissance du Roi : Meruem, niveau 8, souverain de l'essaim ; la Reine meurt en le mettant au monde.
  kingBorn(k, q) {
    const g = this.game, c = q.home;
    const p = g.world.nearestWalkable(q.x - 1.5, q.y + 0.5, 2) || { x: q.x, y: q.y };
    const u = new Unit(UNIT_TYPES.insect, p.x, p.y, 8, { sex: 'male' });
    u.name = 'Meruem';
    u.age = 18;
    u.parents = [q];
    u.gz = g.world.groundZ(u.x, u.y);
    u.home = c;
    c.members.add(u);
    g.units.push(u);
    k.hive.king = u;
    k.hive.royal = 0;
    g.kingdoms.setRuler(k, u);
    g.effects.ring(u.sx, u.sy, 30, '#b4d4b0', 0.9);
    g.effects.sparkle(u.sx, u.sy - 12, ['#ffe07a', '#b4d4b0', '#ffffff'], 18);
    g.effects.text(u.sx, u.sy - 40, 'Le Roi est né !', '#ffe07a', true);
    g.bus.emit('spawn', u);
    this.emit('king_born', { k, u, q });
    // elle meurt en lui donnant la vie
    q.hp = 0;
    q.die();
    g.bus.emit('death', { victim: q, killer: null });
  }

  queenDied(q, killer) {
    const k = q.home && q.home.kingdom, h = k && k.hive;
    if (!h || h.queen !== q) return;
    if (h.king) return; // morte en couches : déjà raconté
    h.lost = true;
    this.emit('queen_dead', { k, u: q, by: killer });
  }
}
