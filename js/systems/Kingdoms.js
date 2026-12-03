import { Camp, BUILDINGS } from '../entities/Camp.js';
import { Kingdom } from '../entities/Kingdom.js';
import { clanName, resetNames } from '../entities/names.js';
import { OBJ, OBJECTS } from '../world/objects.js';
import { TILES } from '../world/tiles.js';
import { pick, rand } from '../core/rng.js';

// Villages et royaumes, façon WorldBox.
//  - chaque groupe posé loin des autres fonde son campement et son royaume ;
//  - le campement décide de ses chantiers (maisons, puis grande salle) quand le stock le
//    permet ; les bâtisseurs les élèvent ; la grande salle en fait un village ;
//  - chaque colonie règne sur un territoire qui grandit avec elle (frontières colorées) ;
//  - un souverain (le plus renommé, puis ses enfants en héritent), des chefs de village ;
//  - un village plein envoie un couple fonder une colonie plus loin, dans le même royaume.
const PLAN_EVERY = 1.5;   // secondes entre deux décisions de chantier
const MAX_HOUSES = 12;
const MAX_SETTLEMENTS = 8;

export class Kingdoms {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.byId = new Map();   // id de campement -> campement (pour le territoire)
    this.t = 0;
    game.bus.on('newYear', () => this.year());
    game.bus.on('death', ({ victim, killer }) => this.onDeath(victim, killer));
    game.bus.on('life', (e) => { if (e.kind === 'oldage') this.onDeath(e.u); });
  }

  clear() { this.list = []; this.byId.clear(); this.t = 0; resetNames(); }

  get alive() { return this.list.filter((k) => !k.fallen); }

  // ---------------------------------------------------------------- fondations
  register(c) { this.byId.set(c.id, c); }

  found(c, founder) {
    const k = new Kingdom(c.type, c, this.list.filter((x) => !x.fallen).map((x) => x.color));
    k.founded = this.game.clock.year;
    c.kingdom = k;
    this.list.push(k);
    this.register(c);
    if (founder) this.giveClan(founder);
    this.claim(c);
    this.game.bus.emit('realm', { kind: 'kingdom', k, u: founder });
    return k;
  }

  giveClan(u) { if (!u.clan) u.clan = clanName(u.type.id); }

  // ---------------------------------------------------------------- boucle
  update(dt) {
    this.t += dt;
    if (this.t < PLAN_EVERY) return;
    this.t = 0;
    const g = this.game;
    for (const c of g.camps) {
      if (c.dead) continue;
      if (c.population === 0) { this.abandon(c); continue; }
      this.plan(c);
      const king = c.kingdom && c.kingdom.king;
      if (c.kingdom && (!king || (!king.alive && !king.ko))) this.crown(c.kingdom); // à terre : on attend son sort
    }
    g.camps = g.camps.filter((c) => !c.dead);
  }

  // Quel chantier lancer ? La grande salle dès que le campement compte 5 âmes, sinon une
  // maison quand on commence à être à l'étroit.
  plan(c) {
    if (c.site) {
      // chantier bloqué (personne n'arrive à y travailler) : abandonné et remboursé
      c.site.age = (c.site.age || 0) + PLAN_EVERY;
      if (c.site.age > 90 && c.site.work === 0) {
        for (const [r, n] of Object.entries(BUILDINGS[c.site.kind].cost)) c.stock[r] += n;
        this.game.world.setObj(c.site.tx, c.site.ty, 0);
        c.site = null;
      } else this.ensureBuilder(c);
      return;
    }
    const pop = c.population, houses = c.count('house');
    // on garde de quoi bâtir la grande salle avant de multiplier les maisons
    const saving = !c.isVillage && pop >= 4 && c.stock.wood < BUILDINGS.hall.cost.wood + BUILDINGS.house.cost.wood;
    let kind = null;
    if (!c.isVillage && pop >= 4 && c.canAfford('hall')) kind = 'hall';
    else if (houses < MAX_HOUSES && c.canAfford('house') && !saving && (houses < Math.ceil(pop / 3) + 1 || pop >= c.cap - 4)) kind = 'house';
    if (!kind) return;
    const spot = this.findSpot(c, kind);
    if (!spot) return;
    c.pay(kind);
    this.game.world.setObj(spot.tx, spot.ty, OBJ.site);
    c.site = { kind, tx: spot.tx, ty: spot.ty, work: 0, need: BUILDINGS[kind].work };
    this.ensureBuilder(c);
  }

  // Une case libre et plate autour du feu, sans coller un autre bâtiment (on garde des rues).
  findSpot(c, kind) {
    const w = this.game.world, lv = w.level(c.tx, c.ty);
    const rMax = Math.min(7, 3 + Math.floor(c.buildings.length / 3));
    for (let r = kind === 'hall' ? 2 : 2; r <= rMax; r++) {
      const cands = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tx = c.tx + dx, ty = c.ty + dy;
        if (tx < 2 || ty < 2 || tx >= w.w - 2 || ty >= w.h - 2) continue;
        const i = w.idx(tx, ty), t = TILES[w.tiles[i]];
        if (t.liquid || w.objs[i] || w.reserved.has(i) || Math.abs(w.levels[i] - lv) > 1) continue;
        const own = w.owner[i];
        if (own && own !== c.id && this.byId.get(own)?.kingdom !== c.kingdom) continue;
        let ok = true, stand = 0;
        for (const [nx, ny] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (w.walkable(tx + nx + 0.5, ty + ny + 0.5)) stand++;
        if (stand < 2) continue;
        if (this.game.units.some((u) => Math.floor(u.x) === tx && Math.floor(u.y) === ty)) continue; // personne dessous
        for (let ny = -1; ny <= 1 && ok; ny++) for (let nx = -1; nx <= 1; nx++) {
          const j = w.idx(tx + nx, ty + ny), o = OBJECTS[w.objs[j]];
          if (o && (o.building || o.fire) && (nx || ny)) { ok = false; break; }
          if ((!nx || !ny) && (nx || ny) && (TILES[w.tiles[j]].liquid || w.levels[j] !== w.levels[i])) { ok = false; break; }
        }
        if (ok) cands.push({ tx, ty });
      }
      if (cands.length) return pick(cands);
    }
    return null;
  }

  // Un chantier sans bâtisseur : un adulte change de métier.
  ensureBuilder(c) {
    const adults = [...c.members].filter((m) => m.alive && m.isCivilian && m.ageGroup === 'adult');
    if (adults.some((m) => m.job === 'builder')) return;
    const counts = {};
    for (const m of adults) counts[m.job] = (counts[m.job] || 0) + 1;
    const pickable = adults.filter((m) => m.job !== 'farmer' || counts.farmer > 1).filter((m) => !m.load);
    if (!pickable.length) return;
    const u = pickable.sort((a, b) => (counts[b.job] || 0) - (counts[a.job] || 0))[0];
    this.game.work.release(u);
    u.job = 'builder';
    u.setLevel(u.level);
  }

  // Un cycle de marteau sur le chantier.
  progress(c) {
    const s = c.site;
    if (!s) return;
    s.work++;
    if (s.work < s.need) return;
    const g = this.game, w = g.world;
    w.setObj(s.tx, s.ty, OBJ[`${s.kind}_${c.type.id}`] || OBJ[`${s.kind}_knight`]);
    c.buildings.push({ kind: s.kind, tx: s.tx, ty: s.ty });
    c.site = null;
    const sx = (s.tx - s.ty) * 16, sy = (s.tx + s.ty + 1) * 8 - w.level(s.tx, s.ty) * 8;
    g.effects.dust(sx, sy, 16);
    g.effects.sparkle(sx, sy - 20, ['#ffe07a', '#ffffff', '#e0b23a'], 14);
    this.claim(c);
    if (s.kind === 'hall') g.bus.emit('realm', { kind: 'village', c, k: c.kingdom });
  }

  // ---------------------------------------------------------------- territoire
  claim(c) {
    const w = this.game.world, R = c.radius, R2 = R * R;
    for (let ty = Math.max(0, Math.floor(c.ty - R)); ty <= Math.min(w.h - 1, Math.ceil(c.ty + R)); ty++) {
      for (let tx = Math.max(0, Math.floor(c.tx - R)); tx <= Math.min(w.w - 1, Math.ceil(c.tx + R)); tx++) {
        const dx = tx - c.tx, dy = ty - c.ty;
        if (dx * dx + dy * dy > R2) continue;
        const i = w.idx(tx, ty);
        if (TILES[w.tiles[i]].liquid && TILES[w.tiles[i]].key === 'deep') continue;
        const own = w.owner[i];
        if (own && own !== c.id) {
          // la case reste à la colonie la plus proche
          const o = this.byId.get(own);
          if (o && !o.dead && Math.hypot(tx - o.tx, ty - o.ty) <= Math.hypot(dx, dy)) continue;
        }
        w.owner[i] = c.id;
      }
    }
    w.ownerVersion++;
  }

  unclaim(c) {
    const w = this.game.world;
    for (let i = 0; i < w.owner.length; i++) if (w.owner[i] === c.id) w.owner[i] = 0;
    w.ownerVersion++;
  }

  kingdomAt(tx, ty) {
    const w = this.game.world;
    if (tx < 0 || ty < 0 || tx >= w.w || ty >= w.h) return null;
    const c = this.byId.get(w.owner[w.idx(tx, ty)]);
    return c && !c.dead ? c.kingdom : null;
  }

  // Plus personne : le campement est abandonné (les bâtiments restent, en ruine silencieuse).
  abandon(c) {
    c.dead = true;
    if (c.site) { this.game.world.setObj(c.site.tx, c.site.ty, 0); c.site = null; }
    this.unclaim(c);
    const k = c.kingdom;
    if (!k) return;
    k.settlements = k.settlements.filter((s) => s !== c);
    if (!k.settlements.length) { k.fallen = true; this.game.bus.emit('realm', { kind: 'fall', k }); return; }
    if (k.capital === c) { k.capital = k.settlements[0]; this.game.bus.emit('realm', { kind: 'capital', k, c: k.capital }); }
  }

  // ---------------------------------------------------------------- souverains
  score(u) {
    return (u.renown || 0) + u.level * 8 + (u.role === 'soldier' ? 12 : 0) + Math.min(u.age, 50) * 0.3 - (u.age > 70 ? 20 : 0);
  }

  candidates(k) { return k.members().filter((m) => m.ageGroup === 'adult' || m.ageGroup === 'elder'); }

  crown(k, heir = null, dead = null) {
    const old = k.king || dead;
    if (k.king && k.king.alive) return;
    let best = heir;
    if (!best) {
      const all = this.candidates(k);
      if (!all.length) { k.king = null; return; }
      best = all.sort((a, b) => this.score(b) - this.score(a))[0];
    }
    this.setRuler(k, best);
    this.game.bus.emit('realm', { kind: old ? 'succession' : 'king', k, u: best, old });
  }

  setRuler(k, u) {
    if (k.king && k.king !== u) { k.king.ruler = null; k.king.refreshVariant(); }
    k.king = u;
    k.kings.push(u.name);
    u.ruler = k;
    this.giveClan(u);
    u.refreshVariant();
    if (k.capital) k.capital.chief = u;
  }

  onDeath(u, killer = null) {
    const k = u.ruler;
    if (!k || k.king !== u) return;
    u.ruler = null;
    // tué en duel pour le trône : le vainqueur se couronne
    if (killer && killer.duel === u && killer.alive) {
      killer.duel = null;
      k.king = null;
      this.setRuler(k, killer);
      this.game.bus.emit('war', { kind: 'usurp', k, u: killer, old: u });
      return;
    }
    // l'aîné de ses enfants (adulte, toujours du royaume) hérite ; sinon le plus renommé
    const heirs = (u.children || []).filter((ch) => ch.alive && ch.ageGroup !== 'child' && ch.home && ch.home.kingdom === k);
    heirs.sort((a, b) => b.age - a.age);
    k.king = null;
    this.crown(k, heirs[0] || null, u);
  }

  // ---------------------------------------------------------------- chaque année
  year() {
    const g = this.game;
    for (const c of g.camps) {
      if (c.dead || !c.kingdom) continue;
      // chef du village : le plus renommé (le souverain dans sa capitale)
      if (c.kingdom.capital === c && c.kingdom.king?.alive) c.chief = c.kingdom.king;
      else if (!c.chief || !c.chief.alive || c.chief.home !== c) {
        const all = [...c.members].filter((m) => m.alive && !m.slave && m.ageGroup !== 'child');
        c.chief = all.sort((a, b) => this.score(b) - this.score(a))[0] || null;
      }
      this.colonize(c);
    }
  }

  // Un village à l'étroit envoie un couple (et un éventuel enfant) fonder une colonie.
  colonize(c) {
    const k = c.kingdom, g = this.game;
    if (!c.isVillage || k.settlements.length >= MAX_SETTLEMENTS || c.population < c.cap - 2 || c.stock.food < 10) return;
    if (Math.random() < 0.4) return;
    const adults = [...c.members].filter((m) => m.alive && m.role === 'civilian' && m.ageGroup === 'adult' && m !== k.king && m !== c.chief && !m.task);
    const men = adults.filter((m) => m.persona.sex === 'male'), women = adults.filter((m) => m.persona.sex === 'female');
    if (!men.length || !women.length) return;
    const spot = this.colonySpot(c);
    if (!spot) return;
    const founder = pick(men), wife = pick(women);
    const nc = new Camp(c.type, spot.tx, spot.ty, founder);
    nc.settle(g.world);
    nc.kingdom = k;
    nc.stock.food = 6;
    c.stock.food -= 6;
    k.settlements.push(nc);
    g.camps.push(nc);
    this.register(nc);
    const kid = [...c.members].find((m) => m.alive && m.ageGroup === 'child' && (m.parents || []).includes(founder));
    for (const m of [founder, wife, kid]) {
      if (!m) continue;
      g.work.release(m);
      c.members.delete(m);
      nc.members.add(m);
      m.home = nc;
    }
    // un bâtisseur part avec eux si le village en a deux
    const builders = [...c.members].filter((m) => m.alive && m.job === 'builder');
    if (builders.length > 1) { const b = builders[1]; g.work.release(b); c.members.delete(b); nc.members.add(b); b.home = nc; }
    this.claim(nc);
    g.bus.emit('realm', { kind: 'colony', k, c: nc, from: c, u: founder });
  }

  colonySpot(c) {
    const w = this.game.world;
    for (let tries = 0; tries < 60; tries++) {
      const a = rand(0, Math.PI * 2), d = rand(13, 22);
      const tx = Math.floor(c.tx + Math.cos(a) * d), ty = Math.floor(c.ty + Math.sin(a) * d);
      if (tx < 4 || ty < 4 || tx >= w.w - 4 || ty >= w.h - 4) continue;
      const i = w.idx(tx, ty);
      if (w.objs[i] || !w.walkable(tx + 0.5, ty + 0.5) || !TILES[w.tiles[i]].grassy) continue;
      if (this.game.camps.some((o) => !o.dead && Math.hypot(o.tx - tx, o.ty - ty) < 11)) continue;
      // assez de place autour pour bâtir
      let free = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (w.walkable(tx + dx + 0.5, ty + dy + 0.5)) free++;
      if (free < 34) continue;
      return { tx, ty };
    }
    return null;
  }
}
