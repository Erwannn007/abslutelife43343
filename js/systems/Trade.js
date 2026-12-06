// Le commerce (il faut connaître la roue) : chaque village a son marchand (deux avec un
// marché). Le marchand charge ce que son village a en trop, part vers un village qui en
// manque (du royaume, ou d'un royaume en paix qui ne se méfie pas trop), lui vend sa charge,
// rachète ce qui manque chez lui et rentre avec, plus un bénéfice en or. Il emmène un cheval
// de bât si son village en a. Chaque voyage use les chemins (les routes commerciales se
// creusent d'elles-mêmes), rapproche les royaumes et nourrit leur savoir.
//  - échanges : Camp.routes (Map village → { trips, value, year }) ;
//  - royaume : tradeY (valeur échangée cette année), tradeGold (or gagné en tout).
export const GOODS = {
  food: { name: 'vivres', v: 1 },
  wood: { name: 'bois', v: 1 },
  stone: { name: 'pierre', v: 1.5 },
  wool: { name: 'laine', v: 2 },
  iron: { name: 'fer', v: 3 },
  gold: { name: 'or', v: 4 },
};
const TRADED = ['food', 'wood', 'stone', 'wool', 'iron'];
const RANGE = 46;     // portée d'une caravane (cases), ×1,6 avec la cartographie
const CARGO = 12;     // charge d'un marchand (20 avec un cheval de bât)
const STAFF_EVERY = 3;

export class Trade {
  constructor(game) {
    this.game = game;
    this.t = 0;
  }

  update(dt) {
    this.t += dt;
    if (this.t < STAFF_EVERY) return;
    this.t = 0;
    for (const c of this.game.camps) if (!c.dead) this.staff(c);
  }

  // ---------------------------------------------------------------- marchands
  wanted(c) {
    const k = c.kingdom;
    if (!k || !this.game.tech.has(k, 'wheel') || c.population < 5) return 0;
    return 1 + (c.count('market') ? 1 : 0);
  }

  staff(c) {
    const want = this.wanted(c), civ = [];
    let have = 0;
    for (const m of c.members) {
      if (!m.alive || m.role !== 'civilian' || m.ageGroup !== 'adult' || m.slave) continue;
      if (m.job === 'merchant') have++; else civ.push(m);
    }
    if (have >= want || civ.length < 4) return;
    // un villageois d'un métier où l'on est nombreux (jamais le dernier bâtisseur ni le chef)
    const by = {};
    for (const m of civ) by[m.job] = (by[m.job] || 0) + 1;
    const u = civ.filter((m) => m !== c.chief && !m.runTo && !m.load && by[m.job] >= 2).sort((a, b) => by[b.job] - by[a.job])[0];
    if (!u) return;
    this.game.work.release(u);
    u.job = 'merchant';
    u.setLevel(u.level);
  }

  // ---------------------------------------------------------------- besoins et surplus
  reserve(c, res) {
    const pop = c.population;
    return res === 'food' ? 6 + pop : res === 'wood' ? 16 : res === 'stone' ? 8 : res === 'iron' ? 4 : res === 'wool' ? Math.ceil(pop / 4) + 1 : 0;
  }

  surplus(c, res) { return (c.stock[res] || 0) - this.reserve(c, res); }

  // Peut-on commercer entre ces deux villages ? (pas en guerre ; un autre peuple : pas trop de méfiance)
  open(a, b) {
    if (a === b || !b || b.dead || !a.kingdom || !b.kingdom) return false;
    if (a.kingdom === b.kingdom) return true;
    const r = this.game.diplomacy.rel(a.kingdom, b.kingdom);
    return r.state !== 'war' && r.opinion > (a.faction === b.faction ? -40 : -20);
  }

  // Le meilleur partenaire : ce que j'apporte qui lui manque, ce qu'il a qui me manque.
  partner(c) {
    const k = c.kingdom, range = RANGE * k.bonus.range;
    let best = null, bs = 0;
    for (const b of this.game.camps) {
      if (!this.open(c, b) || (c._blocked && c._blocked.get(b) > this.game.time)) continue;
      const d = Math.hypot(b.x - c.x, b.y - c.y);
      // un royaume connu : on va le chercher loin (au-delà de la mer avec un port) ;
      // un inconnu : seulement s'il est tout près (c'est ainsi qu'on le découvre)
      const familiar = b.kingdom === k || this.game.contacts.knows(k, b.kingdom);
      if (d > (familiar ? range * 2.5 : range) || d < 3) continue;
      const N = this.game.navy;
      if (N.isleAt(b.x, b.y) !== N.isleAt(c.x, c.y) && !N.canSail(k, N.isleAt(c.x, c.y), b.x, b.y)) continue; // pas de port : pas de commerce au-delà de la mer
      let give = 0, take = 0;
      for (const res of TRADED) {
        const s1 = this.surplus(c, res), s2 = this.surplus(b, res), v = GOODS[res].v;
        if (s1 > 0 && s2 < 0) give += Math.min(s1, -s2) * v;
        if (s2 > 0 && s1 < 0) take += Math.min(s2, -s1) * v;
      }
      if (give < 2 && !(take >= 2 && (c.stock.gold || 0) >= 3)) continue;
      const known = c.routes && c.routes.get(b);
      const score = give + take * 0.8 + (known ? Math.min(6, known.trips) : 0) + (b.kingdom !== k ? 3 : 0) - d * 0.12 + Math.random() * 3;
      if (score > bs) { bs = score; best = b; }
    }
    return best;
  }

  // ---------------------------------------------------------------- voyage
  merchantTask(u) {
    const c = u.home, g = this.game;
    if (!c || c.dead || !this.wanted(c) || g.clock.isNight) return null;
    const b = this.partner(c);
    if (!b) return null;
    const horse = this.packHorse(u);
    let room = horse ? CARGO + 8 : CARGO;
    const cargo = {};
    // les biens les plus utiles là-bas d'abord
    const goods = TRADED.map((res) => [res, Math.min(this.surplus(c, res), -this.surplus(b, res))]).filter(([, n]) => n >= 1).sort((x, y) => y[1] * GOODS[y[0]].v - x[1] * GOODS[x[0]].v);
    for (const [res, n0] of goods) {
      const n = Math.min(room, Math.floor(n0) + 3, Math.floor(this.surplus(c, res)));
      if (n <= 0) continue;
      cargo[res] = n; c.stock[res] -= n; room -= n;
      if (room <= 0) break;
    }
    // rien à vendre : on emporte de l'or pour acheter
    if (!Object.keys(cargo).length) { const n = Math.min(6, c.stock.gold || 0); if (n < 3) { if (horse) horse.follow = null; return null; } cargo.gold = n; c.stock.gold -= n; }
    u.cargo = cargo;
    u.setLoad('goods');
    const p = b.dropPoint(g.world, u);
    return { kind: 'trade', trade: true, leg: 'go', dest: b, x: p.x, y: p.y, near: 1.3, anim: 'gather', time: 2.2, horse };
  }

  // un cheval du village, s'il y en a un de libre, porte une partie de la charge
  packHorse(u) {
    const c = u.home, herd = this.game.fauna.herdOf(c);
    const h = herd.find((a) => a.alive && a.species === 'horse' && !a.young && !a.follow && !a.rider && !(a.heldUntil > this.game.time));
    if (h) { h.follow = u; h.caravan = true; }
    return h || null;
  }

  value(cargo) { let v = 0; for (const [res, n] of Object.entries(cargo || {})) v += n * (GOODS[res] ? GOODS[res].v : 1); return v; }

  // Arrivée (true : la tâche continue, le marchand rentre ; false : voyage fini)
  finish(u, T) {
    const g = this.game, c = u.home;
    if (T.leg === 'go') {
      const b = T.dest;
      if (!c || c.dead || !this.open(c, b)) { this.turnBack(u, T); return true; }
      const value = this.value(u.cargo);
      for (const [res, n] of Object.entries(u.cargo)) b.stock[res] = (b.stock[res] || 0) + n;
      // on rachète ce qui manque au village, pour la valeur de ce qu'on a vendu
      let budget = value, room = T.horse && T.horse.alive ? CARGO + 8 : CARGO;
      const back = {};
      const goods = TRADED.map((res) => [res, Math.min(this.surplus(b, res), -this.surplus(c, res) + 4)]).filter(([, n]) => n >= 1).sort((x, y) => y[1] * GOODS[y[0]].v - x[1] * GOODS[x[0]].v);
      for (const [res, n0] of goods) {
        const n = Math.min(room, Math.floor(n0), Math.floor(budget / GOODS[res].v), Math.floor(this.surplus(b, res)));
        if (n <= 0) continue;
        back[res] = n; b.stock[res] -= n; room -= n; budget -= n * GOODS[res].v;
      }
      // le bénéfice (plus avec un marché et la monnaie) ; le village visité y gagne aussi
      const k = c.kingdom, kb = b.kingdom;
      const profit = Math.max(1, Math.round(value * 0.12 * (c.count('market') ? 1.5 : 1) * k.bonus.gold));
      b.stock.gold = (b.stock.gold || 0) + Math.max(1, Math.round(profit * 0.5));
      u.cargo = back;
      T.profit = profit;
      this.record(c, b, value);
      k.tradeY = (k.tradeY || 0) + value;
      if (kb !== k) {
        g.contacts.traded(k, kb, u); // on se connaît désormais (et l'on rapporte des récits)
        kb.tradeY = (kb.tradeY || 0) + value;
        const r = g.diplomacy.rel(k, kb);
        r.opinion = Math.min(100, r.opinion + 2);
      }
      g.effects.bits(u.sx, u.sy - 8, ['#ffe07a', '#e0b23a', '#ffffff'], 8);
      g.effects.text(u.sx, u.sy - 34, `+${profit} or`, '#ffe07a');
      this.turnBack(u, T);
      return true;
    }
    // de retour : on décharge, avec le bénéfice
    this.unload(u, c);
    if (T.profit && c && !c.dead) {
      c.stock.gold = (c.stock.gold || 0) + T.profit;
      if (c.kingdom) c.kingdom.tradeGold = (c.kingdom.tradeGold || 0) + T.profit;
    }
    u.deeds.trade = (u.deeds.trade || 0) + 1;
    u.deeds.work = (u.deeds.work || 0) + 1;
    if (T.horse) T.horse.follow = null;
    return false;
  }

  turnBack(u, T) {
    const c = u.home, p = c.dropPoint(this.game.world, u);
    T.leg = 'back'; T.x = p.x; T.y = p.y; T.walk = 0;
    if (!u.cargo || !Object.keys(u.cargo).length) u.setLoad(null);
  }

  // Voyage abandonné (chemin introuvable) : la charge rentre au village.
  abort(u, T) {
    if (T && T.horse) T.horse.follow = null;
    // pas de chemin jusque-là (île, montagnes) : on n'y retourne pas de sitôt
    const c = u.home;
    if (T && T.leg === 'go' && c && !c.dead) (c._blocked || (c._blocked = new Map())).set(T.dest, this.game.time + 240);
    if (u.home && !u.home.dead) this.unload(u, u.home);
  }

  unload(u, c) {
    if (c && !c.dead) for (const [res, n] of Object.entries(u.cargo || {})) c.stock[res] = (c.stock[res] || 0) + n;
    u.cargo = null;
    u.setLoad(null);
  }

  record(a, b, value) {
    const Y = this.game.clock.year;
    for (const [x, y] of [[a, b], [b, a]]) {
      const R = x.routes || (x.routes = new Map());
      let r = R.get(y);
      if (!r) {
        r = { trips: 0, value: 0, year: Y };
        R.set(y, r);
        if (x === a && a.kingdom !== b.kingdom && !this.known(a.kingdom, b.kingdom)) this.game.bus.emit('trade', { kind: 'first', a, b });
      }
      r.trips++; r.value += value; r.year = Y;
    }
    // au deuxième voyage, la piste devient une route (pavée plus tard avec les chaussées)
    const r = a.routes.get(b);
    if (r.trips === 2) this.game.roads.link(a, b);
  }

  // ces deux royaumes ont-ils déjà commercé ? (une route entre deux de leurs villages)
  known(ka, kb) {
    for (const s of ka.settlements) if (s.routes) for (const [o, r] of s.routes) if (o.kingdom === kb && r.trips > 1) return true;
    return false;
  }

  // ---------------------------------------------------------------- lecture (interface)
  // Routes d'un royaume : [{ a, b, trips, value, year }] (chaque paire une fois)
  routesOf(k) {
    const out = [], seen = new Set();
    for (const a of k.settlements) {
      if (a.dead || !a.routes) continue;
      for (const [b, r] of a.routes) {
        if (b.dead) continue;
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ a, b, ...r });
      }
    }
    return out.sort((x, y) => y.value - x.value);
  }

  // Les marchands en route (pour suivre une caravane)
  caravans(k) {
    const out = [];
    for (const s of k.settlements) for (const m of s.members) if (m.alive && m.job === 'merchant' && m.task && m.task.trade) out.push(m);
    return out;
  }
}
