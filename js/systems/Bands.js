import { UNIT_TYPES } from '../entities/unitTypes.js';
import { Unit } from '../entities/Unit.js';
import { rollJob } from '../entities/jobs.js';
import { OBJECTS, OBJ } from '../world/objects.js';
import { TILES } from '../world/tiles.js';
import { rand, pick } from '../core/rng.js';
import { CONFIG } from '../config.js';
import { laws } from '../core/laws.js';

// Le monde hors des royaumes, façon Kenshi : des bandes errantes et les ruines des villages morts.
//
// BANDES (`this.list`, objets ordinaires, sauvegardés) : des gens sans royaume qui vivent ensemble.
//  - brigand   : ennemis de tous ; rançonnent les villages faibles, détroussent les caravanes,
//                s'installent dans les ruines (repaire) ; les villages pillés envoient une traque ;
//  - mercenary : compagnie libre ; louée par un royaume en guerre (payée en or chaque année),
//                elle se joint à ses campagnes ; mal payée, elle part, ou se fait brigande ;
//  - nomad     : peuple errant, paisible ; finit par trouver une terre libre et y fonder un royaume.
// D'où elles viennent : déserteurs (royaumes qui perdent leur guerre ou ont faim), vaincus qui ne
// ploient pas le genou après une conquête, esclaves libérés sans foyer (`u.outlaw`), et bandes
// venues d'ailleurs (`arrive`). Un individu de bande : `u.band` (et `u.home = null`).
// Une bande s'éteint quand ses membres meurent ; riche et lasse d'errer, elle s'établit (royaume).
//
// RUINES (`this.ruins`) : un village dont tous les habitants sont morts n'est plus laissé intact :
// ses maisons s'écroulent (objets `ruin_s` `ruin_l` `ruin_w`, render/objectArt.js). Une ruine garde
// les restes de ses réserves (pillés par les bandes, qui en font leur repaire) ; un royaume voisin
// peut la reprendre et rebâtir dessus (`ruinSpot` → `Kingdoms.colonize`, matériaux récupérés).
//
// Hostilité : `hostile(a, o, ba, bo)` appelée par `Diplomacy.hostile` ; une compagnie louée se
// bat pour son employeur (`Diplomacy.kOf` renvoie `band.hire`).
// Événements `band` : formed arrive raid raid_end hunt hired released betray leave settle gone
// leader lair desert exile ruin rebuilt (ui/Chronicle.js).

const STEP = 0.5;
const GATHER_EVERY = 2;
const ARRIVE_EVERY = [100, 200];
const RAID_TIME = 60;
const HUNT_TIME = 120;
const LONER_TIME = 25;      // un hors-la-loi seul finit par devenir une bande d'un seul
const MAX_RUINS = 30;
const LOOT = ['gold', 'iron', 'food', 'wool', 'goods', 'wood', 'stone'];

export const BAND_KINDS = {
  brigand: { label: 'Brigands', one: ['Brigand', 'Brigande'], banner: ['#1e1410', '#3e2a20', '#62443a', '#8a6656'], color: '#c89a84' },
  mercenary: { label: 'Compagnie libre', one: ['Mercenaire', 'Mercenaire'], banner: ['#341608', '#6a3212', '#a0521c', '#d08438'], color: '#e8a050' },
  nomad: { label: 'Nomades', one: ['Nomade', 'Nomade'], banner: ['#3e3016', '#6e5a2e', '#a08a50', '#d0b878'], color: '#e0cc98' },
};

const NAMES = {
  brigand: [(L) => `La Bande à ${L}`, () => `Les Loups ${pick(['gris', 'noirs', 'du Val', 'des Collines', 'maigres'])}`,
    () => `Les Lames ${pick(['rouillées', 'sanglantes', 'brisées', 'noires'])}`, () => `Les Corbeaux ${pick(['du Gué', 'de la Lande', 'affamés'])}`,
    () => pick(['Les Écorcheurs', 'Les Sans-Nom', 'Les Coupe-Jarrets', 'Les Chiens Fous', 'Les Rôdeurs'])],
  mercenary: [() => `La Compagnie ${pick(['Noire', 'Blanche', 'Grise', 'Rouge', 'de Fer', 'du Lion', 'du Corbeau', 'des Loups'])}`,
    (L) => `Les Lames de ${L}`, () => `Les ${pick(['Fers Rouges', 'Boucliers Brisés', 'Fils de la Guerre', 'Épées Louées'])}`],
  nomad: [(L) => `Le Clan de ${L}`, () => `Les Fils du ${pick(['Vent', 'Désert', 'Couchant', 'Levant'])}`,
    () => `La Tribu ${pick(['des Cendres', 'de la Poussière', 'des Étoiles', 'du Long Chemin'])}`, () => 'Les Errants'],
};

const free = (u) => u.alive && !u.remove && !u.aboard && !u.ko;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Bands {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.ruins = [];
    this.nextId = 1;
    this.t = 0; this.gt = 0; this.at = rand(40, 80);
    game.bus.on('newYear', () => this.year());
    game.bus.on('death', (e) => this.onDeath(e));
  }

  clear() { this.list.length = 0; this.ruins.length = 0; this.nextId = 1; this.at = rand(40, 80); }

  emit(kind, data) { this.game.bus.emit('band', { kind, ...data }); }

  // ================================================================ hostilité
  // (ba, bo : bandes non louées de a et de o ; au moins une des deux)
  hostile(a, o, ba, bo) {
    if (ba && bo) return ba !== bo && (ba.kind === 'brigand' || bo.kind === 'brigand');
    const b = ba || bo, other = ba ? o : a;
    if (b.kind === 'brigand') return true;
    const k = this.game.diplomacy.kOf(other);
    return !!k && b.foes.includes(k);
  }

  // ================================================================ boucle
  update(dt) {
    this.t += dt;
    if (this.t < STEP) return;
    const step = this.t;
    this.t = 0;
    if ((this.gt += step) >= GATHER_EVERY) { this.gt = 0; if (laws.bands) this.gather(); }
    if ((this.at -= step) <= 0) { this.at = rand(ARRIVE_EVERY[0], ARRIVE_EVERY[1]); if (laws.bands) this.arrive(); }
    for (let i = this.list.length - 1; i >= 0; i--) this.think(this.list[i], step);
  }

  maxBands() { return Math.max(3, Math.min(10, Math.round(this.game.world.w / 20))); }

  // ---------------------------------------------------------------- formation
  // Les hors-la-loi (`u.outlaw`) rejoignent une bande proche, ou en forment une ensemble.
  gather() {
    const g = this.game, N = g.navy, out = [];
    for (const u of g.units) {
      if (u.band && !this.list.includes(u.band)) { u.band = null; u.outlaw = true; } // bande éteinte (disparu revenu)
      if (u.band && u.alive && !u.band.members.includes(u)) u.band.members.push(u);   // revenu d'un K.O. (Nemesis)
      if (!u.outlaw || u.band || !free(u) || u.slave || u.runTo || u.mission || u.escaping || u.queen || u.ageGroup === 'child') continue;
      if (u.home && !u.home.dead) { u.outlaw = false; continue; } // il a retrouvé un foyer
      out.push(u);
    }
    for (const u of out) {
      if (u.band) continue;
      const isle = N.isleAt(u.x, u.y);
      let best = null, bd = 20;
      for (const b of this.list) {
        if (b.hire || b.mode === 'settle') continue;
        const d = dist(u, b.spot);
        if (d < bd && N.isleAt(b.spot.x, b.spot.y) === isle) { bd = d; best = b; }
      }
      if (best) { this.join(u, best); continue; }
      const mates = out.filter((o) => !o.band && o !== u && dist(o, u) < 8);
      if (u.outlawT == null) u.outlawT = g.time;
      if (!mates.length && g.time - u.outlawT < LONER_TIME) continue;
      const group = [u, ...mates.slice(0, 7)];
      this.create(this.kindFor(u, u.outlawWhy), group, u.outlawWhy || 'outlaws');
    }
  }

  kindFor(u, why) {
    const T = u.persona.temper;
    if (why === 'desert' || T === 'cruel' || T === 'berserk' || T === 'coward') return Math.random() < 0.8 ? 'brigand' : 'mercenary';
    if (why === 'slave') return Math.random() < 0.6 ? 'brigand' : 'nomad';
    return Math.random() < 0.55 ? 'mercenary' : Math.random() < 0.5 ? 'nomad' : 'brigand';
  }

  // Un individu quitte son village et devient hors-la-loi (déserteur, vaincu, exilé).
  exile(u, why) {
    const g = this.game, c = u.home;
    if (u.ruler || u.queen) return; // (jamais le souverain)
    if (c) { c.members.delete(u); if (c.chief === u) c.chief = null; }
    g.work.release(u);
    u.home = null;
    u.raid = null;
    u.front = null;
    u.outlaw = true;
    u.outlawWhy = why;
    u.outlawT = g.time;
    this.emit(why === 'desert' ? 'desert' : 'exile', { u, c, k: c && c.kingdom });
  }

  join(u, b) {
    const g = this.game;
    if (u.home) { u.home.members.delete(u); if (u.home.chief === u) u.home.chief = null; }
    g.work.release(u);
    u.home = null;
    u.raid = null;
    u.band = b;
    u.outlaw = false;
    u.outlawWhy = null;
    u.outlawT = null;
    u.ruler = null;
    if (u.role !== 'soldier') {
      // une bande ne nourrit pas de bouches inutiles : chacun porte une arme
      u.role = 'soldier';
      u.job = null;
      u.setLoad && u.setLoad(null);
      u.setLevel(Math.max(1, u.level));
      u.hp = u.maxHp;
    }
    u.refreshVariant();
    b.members.push(u);
  }

  create(kind, group, why) {
    const g = this.game, K = BAND_KINDS[kind];
    const leader = group.slice().sort((a, b) => b.level * 10 + b.renown - a.level * 10 - a.renown)[0];
    let name = '';
    for (let i = 0; i < 6 && (!name || this.list.some((b) => b.name === name)); i++) name = pick(NAMES[kind])(leader.name);
    const b = {
      id: this.nextId++, kind, name, leader, members: [], born: g.clock.year, why,
      spot: { x: leader.x, y: leader.y, radius: 4, name, dead: false }, // centre de la bande (aussi cible des traques)
      goal: null, mode: 'roam', t: 0, target: null, start: 0, stock: {}, loot: 0, lootGoal: 0,
      hire: null, until: 0, foes: [], lair: null, kills: 0, raids: 0, rest: 0,
      banner: K.banner.slice(), color: K.color,
    };
    this.list.push(b);
    for (const u of group) this.join(u, b);
    this.emit(why === 'arrive' ? 'arrive' : 'formed', { b, u: leader, n: group.length, why });
    return b;
  }

  // Des étrangers arrivent d'au-delà des terres connues : une bande se forme loin des villages.
  arrive() {
    const g = this.game, w = g.world, K = g.kingdoms;
    if (!w || g.mode !== 'play' || !K.alive.length || this.list.length >= this.maxBands()) return;
    let alive = 0;
    for (const u of g.units) if (u.alive) alive++;
    if (alive > CONFIG.POP_BUDGET * 0.85) return;
    let spot = null;
    for (let i = 0; i < 60 && !spot; i++) {
      const tx = Math.floor(rand(4, w.w - 4)), ty = Math.floor(rand(4, w.h - 4)), j = w.idx(tx, ty);
      if (w.owner[j] || !w.walkable(tx + 0.5, ty + 0.5) || !TILES[w.tiles[j]].grassy) continue;
      if (K.campsNear(tx, ty, 18) || !K.campsNear(tx, ty, 50)) continue; // loin des villages, mais pas au bout du monde
      spot = { x: tx + 0.5, y: ty + 0.5 };
    }
    if (!spot) return;
    const r = Math.random(), kind = r < 0.45 ? 'brigand' : r < 0.75 ? 'mercenary' : 'nomad';
    const present = [...new Set(g.camps.filter((c) => !c.dead).map((c) => c.type.id))];
    const all = Object.keys(UNIT_TYPES).filter((id) => id !== 'insect');
    const type = UNIT_TYPES[Math.random() < 0.5 && present.length ? pick(present) : pick(all)];
    const n = 3 + Math.floor(Math.random() * 4), group = [];
    for (let i = 0; i < n; i++) {
      const p = w.nearestWalkable(spot.x + rand(-1.5, 1.5), spot.y + rand(-1.5, 1.5), 2) || spot;
      const u = new Unit(type, p.x, p.y, i === 0 ? 3 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 3));
      u.gz = w.groundZ(u.x, u.y);
      g.units.push(u);
      g.kingdoms.giveClan(u);
      g.bus.emit('spawn', u);
      g.peoples.spawned(u);
      group.push(u);
    }
    this.create(kind, group, 'arrive');
  }

  // ---------------------------------------------------------------- vie d'une bande
  think(b, step) {
    const g = this.game, N = g.navy;
    b.members = b.members.filter((u) => u.band === b && (u.alive || u.ko) && !(u.remove && !u.ko));
    if (!b.members.length) { this.end(b, 'gone'); return; }
    // (un chef à terre, K.O., reste le chef : on attend son sort)
    const L = b.leader;
    if (!L || L.band !== b || (!L.alive && !L.ko)) {
      const up = b.members.filter((u) => u.alive);
      if (up.length) {
        b.leader = up.sort((x, y) => y.level * 10 + y.renown - x.level * 10 - x.renown)[0];
        if (L && b.leader !== L && up.length > 1) this.emit('leader', { b, u: b.leader, old: L });
      }
    }
    // centre de la bande (pour la marche, les traques, le fanion)
    let sx = 0, sy = 0, n = 0;
    for (const u of b.members) if (u.alive && !u.aboard) { sx += u.x; sy += u.y; n++; }
    if (n) { b.spot.x = sx / n; b.spot.y = sy / n; }
    b.t -= step;
    if (b.hire) { this.serve(b); return; }
    switch (b.mode) {
      case 'raid': this.raiding(b, n); return;
      case 'settle': this.settling(b); return;
      case 'lair': {
        const r = b.lair;
        if (!r || !this.ruins.includes(r)) { b.lair = null; b.mode = 'roam'; b.t = 0; return; }
        if (dist(b.spot, r) < 3) {
          // le repaire : on fouille les décombres
          let got = 0;
          for (const res in r.stock) { const v = Math.floor(r.stock[res] || 0); if (v > 0) { b.stock[res] = (b.stock[res] || 0) + v; got += v; } r.stock[res] = 0; }
          b.loot += got;
          b.mode = 'roam';
          b.t = rand(10, 20);
          this.emit('lair', { b, r, got, at: { x: (r.x - r.y) * 16, y: (r.x + r.y) * 8 } });
        } else if (b.t < -90) { b.lair = null; r.lair = null; b.mode = 'roam'; b.t = 0; } // introuvable
        return;
      }
    }
    // ---- errance : une nouvelle idée quand la précédente est faite
    if (b.t > 0 && b.goal && dist(b.spot, b.goal) > 2.5) return;
    b.t = rand(18, 35);
    const isle = N.isleAt(b.spot.x, b.spot.y);
    if (b.kind === 'brigand') {
      const prey = Math.random() < 0.35 && !(b.rest > g.time) ? this.prey(b, n, isle) : null;
      if (prey) { this.startRaid(b, prey, n); return; }
      if (!b.lair && Math.random() < 0.5) { const r = this.nearRuin(b.spot, isle, 40); if (r) { b.lair = r; r.lair = b; b.mode = 'lair'; b.goal = { x: r.x, y: r.y }; b.t = 0; return; } }
    } else if (b.kind === 'mercenary') {
      if (this.seekEmployer(b, n, isle)) return;
    }
    // un point libre, loin des villages (autour du repaire s'il y en a un)
    const c0 = b.lair && this.ruins.includes(b.lair) && Math.random() < 0.6 ? b.lair : b.spot;
    const R = b.lair ? [3, 10] : b.kind === 'nomad' ? [12, 30] : [8, 22];
    b.goal = this.freePoint(c0, R, isle) || b.goal || { x: b.spot.x, y: b.spot.y };
  }

  freePoint(c0, R, isle) {
    const w = this.game.world, N = this.game.navy;
    for (let i = 0; i < 20; i++) {
      const a = rand(0, Math.PI * 2), d = rand(R[0], R[1]);
      const x = c0.x + Math.cos(a) * d, y = c0.y + Math.sin(a) * d, tx = x | 0, ty = y | 0;
      if (tx < 2 || ty < 2 || tx >= w.w - 2 || ty >= w.h - 2) continue;
      if (!w.walkable(x, y) || w.owner[w.idx(tx, ty)] || (isle && N.isleAt(x, y) !== isle)) continue;
      return { x, y };
    }
    return null;
  }

  // Où chacun marche (AISystem, quand il n'a ni adversaire ni campagne) : autour du but de la bande.
  steer(u) {
    const b = u.band, G = b.goal || b.spot, i = (u.id * 7) % 9;
    const tx = G.x + ((i % 3) - 1) * 1.3, ty = G.y + (((i / 3) | 0) - 1) * 1.3;
    if (Math.hypot(tx - u.x, ty - u.y) < 1.8) this.game.ai.wander(u, this.game.ai.dt);
    else this.game.ai.marchTo(u, tx, ty, 1.5);
  }

  // ---------------------------------------------------------------- brigands : rançonner les villages
  defenders(c) { let n = 0; for (const m of c.members) if (m.alive && m.role === 'soldier' && !m.raid) n++; return n; }

  prey(b, n, isle) {
    const g = this.game, N = g.navy;
    if (n < 3) return null; // trop peu nombreux : on se cache et on recrute
    let best = null, bs = -1e9;
    for (const c of g.camps) {
      if (c.dead || !c.kingdom) continue;
      const d = dist(c, b.spot);
      if (d > 45 || N.isleAt(c.x, c.y) !== isle || (c.walls && c.walls.sealed)) continue;
      const def = this.defenders(c);
      if (def >= n) continue; // trop bien gardé
      const S = c.stock, wealth = (S.gold || 0) * 3 + (S.iron || 0) * 2 + (S.food || 0) + (S.wool || 0) + (S.goods || 0) * 2;
      const sc = Math.min(60, wealth * 0.5) - d * 0.8 - def * 6 + rand(0, 12);
      if (sc > bs) { bs = sc; best = c; }
    }
    return best;
  }

  startRaid(b, c, n) {
    b.mode = 'raid';
    b.target = c;
    b.goal = { x: c.x, y: c.y };
    b.t = RAID_TIME;
    b.start = n;
    b.loot = 0;
    b.lootGoal = 8 + n * 4;
    b.sacked = false;
    b.raids++;
    this.emit('raid', { b, c, u: b.leader, n });
  }

  raiding(b, n) {
    const c = b.target, g = this.game, fx = g.effects;
    if (!c || c.dead || b.t <= 0 || b.loot >= b.lootGoal || n < Math.max(1, b.start / 2)) {
      const won = b.loot;
      this.emit('raid_end', { b, c, loot: won, n, lost: b.start - n });
      b.mode = 'roam';
      b.target = null;
      b.t = rand(20, 40);
      b.rest = g.time + rand(60, 120); // on se terre un moment avant le prochain coup
      // on file loin du village
      b.goal = (c && this.freePoint({ x: b.spot.x + (b.spot.x - c.x), y: b.spot.y + (b.spot.y - c.y) }, [6, 18], g.navy.isleAt(b.spot.x, b.spot.y))) || b.goal;
      if (c && !c.dead) this.maybeHunt(c, b);
      return;
    }
    b.goal = { x: c.x, y: c.y };
    const R = c.radius + 1;
    for (const u of b.members) {
      if (!u.alive || dist(u, c) > R) continue;
      if (!b.sacked) { b.sacked = true; this.emit('sack', { b, c, u }); }
      if (Math.random() < 0.3) {
        const x = c.x + rand(-3, 3), y = c.y + rand(-3, 3), sx = (x - y) * 16, sy = (x + y) * 8 - g.world.groundZ(x, y);
        fx.ember(sx, sy - rand(4, 14), '#ffb347');
        if (Math.random() < 0.3) fx.smoke(sx, sy - 10);
      }
      if (u.target && u.target.alive && dist(u.target, u) < 3) continue; // on se bat d'abord
      if (Math.random() > 0.5) continue;
      const S = c.stock, res = LOOT.find((x) => (S[x] || 0) >= 1);
      if (!res) { b.loot = Math.max(b.loot, b.lootGoal); break; }
      const k = Math.min(2, Math.floor(S[res]));
      S[res] -= k;
      b.stock[res] = (b.stock[res] || 0) + k;
      b.loot += k;
      fx.bits(u.sx, u.sy - 12, res === 'gold' ? ['#ffe07a', '#e0b23a'] : ['#b0851e', '#c8a060'], 4);
    }
  }

  // Un village pillé envoie ses guerriers traquer la bande (`raid.kind = 'hunt'`, Slavery.updateRaid).
  maybeHunt(c, b) {
    const g = this.game, k = c.kingdom;
    if (!k || Math.random() < 0.35) return;
    const soldiers = [...c.members].filter((m) => m.alive && m.role === 'soldier' && !m.raid && !m.ruler && !m.queen && !m.aboard && m.hp > m.maxHp * 0.6);
    if (soldiers.length < 3) return;
    const n = Math.min(soldiers.length - 1, b.members.length + 2);
    const party = soldiers.sort((x, y) => y.level - x.level).slice(0, n);
    const raid = { kind: 'hunt', from: c, target: b.spot, t: HUNT_TIME, taken: 0, party, k };
    for (const u of party) { u.raid = raid; u.target = null; }
    if (!b.foes.includes(k)) b.foes.push(k);
    this.emit('hunt', { b, c, k, u: party[0], n });
  }

  // ---------------------------------------------------------------- mercenaires
  seekEmployer(b, n, isle) {
    const g = this.game, D = g.diplomacy, N = g.navy;
    const price = 4 + n * 2;
    let best = null, bs = -1e9;
    for (const k of g.kingdoms.alive) {
      const c = k.capital;
      if (!c || c.dead || b.foes.includes(k) || N.isleAt(c.x, c.y) !== isle) continue;
      if ((c.stock.gold || 0) < price || !k.king || !k.king.alive) continue;
      if (!D.relationsOf(k).some((r) => r.state === 'war')) continue;
      const d = dist(c, b.spot);
      if (d > 80) continue;
      const sc = (c.stock.gold || 0) - d;
      if (sc > bs) { bs = sc; best = k; }
    }
    if (!best) return false;
    best.capital.stock.gold -= price;
    b.stock.gold = (b.stock.gold || 0) + price;
    b.hire = best;
    b.until = g.clock.year + 2;
    b.mode = 'roam';
    for (const u of b.members) u.refreshVariant();
    this.emit('hired', { b, k: best, u: b.leader, price });
    return true;
  }

  // Louée : elle se joint aux campagnes de son employeur, sinon elle campe près de sa capitale.
  serve(b) {
    const g = this.game, k = b.hire;
    if (k.fallen || !k.capital || k.capital.dead) { this.release(b, 'released'); return; }
    let camp = null;
    for (const u of g.units) if (u.raid && u.raid.kind === 'war' && u.raid.k === k && !u.raid.over) { camp = u.raid; break; }
    for (const u of b.members) {
      if (!u.alive || u.raid) continue;
      if (camp) { u.raid = camp; camp.party.push(u); u.target = null; }
    }
    if (!camp) { const c = k.capital; b.goal = { x: c.x + 2.5, y: c.y + 2.5 }; }
  }

  release(b, why) {
    const k = b.hire;
    b.hire = null;
    for (const u of b.members) { if (u.raid && u.raid.kind === 'war') u.raid = null; u.refreshVariant(); }
    b.mode = 'roam';
    b.t = 0;
    if (why === 'betray') { b.kind = 'brigand'; b.banner = BAND_KINDS.brigand.banner.slice(); b.color = BAND_KINDS.brigand.color; if (k && !b.foes.includes(k)) b.foes.push(k); }
    if (k) this.emit(why, { b, k, u: b.leader });
  }

  // ---------------------------------------------------------------- s'établir
  settleSpot(b) {
    const g = this.game, w = g.world, K = g.kingdoms, N = g.navy, isle = N.isleAt(b.spot.x, b.spot.y);
    for (let i = 0; i < 60; i++) {
      const a = rand(0, Math.PI * 2), d = rand(0, 30);
      const tx = Math.floor(b.spot.x + Math.cos(a) * d), ty = Math.floor(b.spot.y + Math.sin(a) * d);
      if (tx < 5 || ty < 5 || tx >= w.w - 5 || ty >= w.h - 5) continue;
      const j = w.idx(tx, ty);
      if (w.objs[j] || w.owner[j] || !w.walkable(tx + 0.5, ty + 0.5) || !TILES[w.tiles[j]].grassy || N.isleAt(tx + 0.5, ty + 0.5) !== isle) continue;
      if (K.campsNear(tx, ty, 16)) continue;
      let room = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (w.walkable(tx + dx + 0.5, ty + dy + 0.5)) room++;
      if (room < 34) continue;
      return { x: tx + 0.5, y: ty + 0.5 };
    }
    return null;
  }

  settling(b) {
    if (!b.goal) { b.mode = 'roam'; return; }
    if (b.t < -120) { b.mode = 'roam'; b.t = 0; return; } // on n'y arrive pas
    if (dist(b.spot, b.goal) > 3) return;
    const w = this.game.world, j = w.idx(b.goal.x | 0, b.goal.y | 0);
    if (w.owner[j] || this.game.kingdoms.campsNear(b.goal.x | 0, b.goal.y | 0, 14)) { b.mode = 'roam'; b.t = 0; return; } // la place est prise
    this.settle(b);
  }

  settle(b) {
    const g = this.game, all = b.members.filter(free);
    if (all.length < 2) { b.mode = 'roam'; return; }
    const lead = b.leader && free(b.leader) ? b.leader : all[0];
    // la moitié pose les armes : ils seront paysans, bûcherons, bâtisseurs
    const civ = all.filter((u) => u !== lead).sort((x, y) => (x.persona.sex === 'female' ? -1 : 0) - (y.persona.sex === 'female' ? -1 : 0) || x.level - y.level).slice(0, Math.ceil(all.length / 2));
    const kin = civ.filter((u) => u.type === lead.type);
    const founder = kin[0] || civ[0];
    if (!founder) { b.mode = 'roam'; return; }
    for (const u of civ) {
      g.work.release(u);
      u.role = 'civilian';
      u.job = u === founder ? 'builder' : rollJob();
      u.setLevel(u.level);
      u.refreshVariant();
    }
    const c = g.foundCamp(founder);
    if (!c) { for (const u of civ) { u.role = 'soldier'; u.job = null; u.setLevel(u.level); u.refreshVariant(); } b.mode = 'roam'; return; }
    founder.home = c; c.members.add(founder);
    for (const u of all) {
      u.band = null;
      u.outlaw = false;
      if (u.home !== c) { u.home = c; c.members.add(u); }
      g.kingdoms.giveClan(u);
      u.refreshVariant();
    }
    for (const res in b.stock) c.stock[res] = (c.stock[res] || 0) + Math.floor(b.stock[res]);
    c.stock.food = Math.max(c.stock.food || 0, 8);
    c.stock.wood = (c.stock.wood || 0) + 8;
    const k = c.kingdom;
    if (k && lead.alive) g.kingdoms.setRuler(k, lead);
    this.emit('settle', { b, k, c, u: lead });
    this.remove(b);
  }

  // ---------------------------------------------------------------- chaque année
  year() {
    const g = this.game, D = g.diplomacy;
    if (!g.world) return;
    for (const b of [...this.list]) {
      // personne ne compte les années d'une bande : la vieillesse les rattrape aussi
      for (const u of b.members) if (u.alive && u.age > u.lifespan) g.population.oldDeath(u);
      const age = g.clock.year - b.born, n = b.members.filter((u) => u.alive).length;
      if (b.hire) {
        const k = b.hire, war = D.relationsOf(k).some((r) => r.state === 'war');
        if (!war && g.clock.year >= b.until) { this.release(b, 'released'); continue; }
        const pay = Math.max(1, Math.ceil(n * 0.8)), c = k.capital;
        if (c && !c.dead && (c.stock.gold || 0) >= pay) { c.stock.gold -= pay; b.stock.gold = (b.stock.gold || 0) + pay; continue; }
        // pas payés
        const T = b.leader.persona.temper;
        this.release(b, T === 'cruel' || T === 'berserk' || T === 'coward' || Math.random() < 0.3 ? 'betray' : 'leave');
        continue;
      }
      if (b.mode !== 'roam') continue;
      const want = b.kind === 'nomad' ? (age >= 2 && n >= 3 ? 0.4 : 0)
        : b.kind === 'brigand' ? (age >= 3 && n >= 4 && b.loot >= 25 ? 0.2 : 0)
        : (age >= 4 && n >= 4 ? 0.15 : 0);
      if (Math.random() >= want) continue;
      const spot = this.settleSpot(b);
      if (spot) { b.mode = 'settle'; b.goal = spot; b.t = 0; }
    }
    // déserteurs : un royaume qui perd sa guerre ou qui a faim voit ses lâches et ses brutes filer
    for (const k of g.kingdoms.alive) {
      const wars = D.relationsOf(k).filter((r) => r.state === 'war');
      const mine = D.power(k);
      const losing = wars.some((r) => D.power(r.other) > mine * 1.6);
      const hungry = k.capital && (k.capital.stock.food || 0) < 2;
      if (!losing && !hungry) continue;
      let left = 0;
      for (const m of k.members()) {
        if (left >= 3) break;
        if (m.role !== 'soldier' || m.ruler || m.raid || m.duel || m.queen || k.captains.includes(m)) continue;
        if (!['coward', 'cruel'].includes(m.persona.temper) || Math.random() > 0.08) continue;
        this.exile(m, 'desert');
        left++;
      }
    }
  }

  // ---------------------------------------------------------------- morts
  onDeath({ victim, killer }) {
    if (!killer || !killer.band) return;
    const b = killer.band;
    b.kills++;
    // une caravane détroussée
    if (victim && victim.job === 'merchant') {
      b.loot += 3;
      b.stock.gold = (b.stock.gold || 0) + 2;
      b.stock.goods = (b.stock.goods || 0) + 2;
      this.emit('robbed', { b, u: killer, v: victim });
    }
  }

  end(b, why) {
    this.remove(b);
    this.emit(why, { b, at: { x: (b.spot.x - b.spot.y) * 16, y: (b.spot.x + b.spot.y) * 8 } });
  }

  remove(b) {
    const i = this.list.indexOf(b);
    if (i >= 0) this.list.splice(i, 1);
    b.spot.dead = true; // les traques s'arrêtent
    if (b.lair) b.lair.lair = null;
    for (const u of b.members) if (u.band === b) { u.band = null; if (!u.home) u.outlaw = true; }
  }

  // ================================================================ ruines
  // Le village est mort (Kingdoms.abandon) : ses bâtiments s'écroulent.
  makeRuin(c) {
    const g = this.game, w = g.world, R = 12, tiles = [];
    let halls = 0;
    for (let ty = Math.max(0, c.ty - R); ty <= Math.min(w.h - 1, c.ty + R); ty++) {
      for (let tx = Math.max(0, c.tx - R); tx <= Math.min(w.w - 1, c.tx + R); tx++) {
        const i = w.idx(tx, ty), id = w.objs[i];
        if (!id) continue;
        const O = OBJECTS[id], own = w.owner[i];
        if (own && own !== c.id) continue;
        let r = null;
        if (O.building) r = O.key === 'site' || O.kind === 'port' ? 0 : O.kind === 'hall' ? 'ruin_l' : O.wall ? 'ruin_w' : 'ruin_s';
        else if (O.key === 'woodpile' || O.key === 'stonepile' || O.key === 'foodpile') r = 0;
        else if (O.key === 'campfire' && tx === c.tx && ty === c.ty) r = 'ruin_s';
        if (r === null) continue;
        if (r === 'ruin_l') halls++;
        w.setObj(tx, ty, r ? OBJ[r] : 0);
        if (r) tiles.push([tx, ty]);
      }
    }
    if (!c.buildings.length || !tiles.length) return null;
    const stock = {};
    for (const res in c.stock) { const v = Math.floor(c.stock[res] || 0); if (v > 0) stock[res] = v; }
    const r = { name: c.place, people: c.type.id, x: c.x, y: c.y, tx: c.tx, ty: c.ty, year: g.clock.year, realm: c.kingdom ? c.kingdom.name : null, tiles, stock, lair: null, n: c.buildings.length, halls };
    this.ruins.push(r);
    if (this.ruins.length > MAX_RUINS) { const o = this.ruins.shift(); if (o.lair) o.lair.lair = null; }
    this.emit('ruin', { r, c, at: { x: (r.x - r.y) * 16, y: (r.x + r.y) * 8 } });
    return r;
  }

  nearRuin(p, isle, R) {
    const N = this.game.navy;
    let best = null, bd = R;
    for (const r of this.ruins) {
      if (r.lair) continue;
      const d = dist(r, p);
      if (d < bd && N.isleAt(r.x, r.y) === isle) { bd = d; best = r; }
    }
    return best;
  }

  // Une ruine que le village c peut reprendre (Kingdoms.colonize), ou null.
  ruinSpot(c) {
    const g = this.game, w = g.world, N = g.navy, isle = N.isleAt(c.x, c.y);
    for (const r of this.ruins) {
      if (r.lair && this.list.includes(r.lair)) continue;
      const d = dist(r, c);
      if (d > 40 || N.isleAt(r.x, r.y) !== isle) continue;
      if (w.owner[w.idx(r.tx, r.ty)] || g.kingdoms.campsNear(r.tx, r.ty, 7)) continue;
      return { tx: r.tx, ty: r.ty, ruin: r };
    }
    return null;
  }

  // On déblaie avant de rebâtir (avant le feu de camp de la nouvelle colonie).
  clearRuin(r) {
    const w = this.game.world, ruinIds = new Set([OBJ.ruin_s, OBJ.ruin_l, OBJ.ruin_w]);
    for (const [tx, ty] of r.tiles) if (ruinIds.has(w.objs[w.idx(tx, ty)])) w.setObj(tx, ty, 0);
    const i = this.ruins.indexOf(r);
    if (i >= 0) this.ruins.splice(i, 1);
  }

  rebuilt(r, c) {
    // pierres et poutres récupérées dans les décombres, et ce qui restait des réserves
    c.stock.wood = (c.stock.wood || 0) + 3 * r.n;
    c.stock.stone = (c.stock.stone || 0) + 3 * r.n + 4 * r.halls;
    for (const res in r.stock) c.stock[res] = (c.stock[res] || 0) + (r.stock[res] || 0);
    c.place = r.name;
    this.emit('rebuilt', { r, c, k: c.kingdom });
  }
}
