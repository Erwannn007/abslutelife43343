import { Camp, BUILDINGS } from '../entities/Camp.js';
import { Kingdom } from '../entities/Kingdom.js';
import { clanName, resetNames } from '../entities/names.js';
import { OBJ, OBJECTS } from '../world/objects.js';
import { TILES } from '../world/tiles.js';
import { pick, rand } from '../core/rng.js';
import { driveOf } from '../entities/drives.js';
import { laws } from '../core/laws.js';

// Villages et royaumes, façon WorldBox.
//  - chaque groupe posé loin des autres fonde son campement et son royaume ;
//  - le campement décide de ses chantiers (maisons, puis grande salle) quand le stock le
//    permet ; les bâtisseurs les élèvent ; la grande salle en fait un village ;
//  - chaque colonie règne sur un territoire qui grandit avec elle (frontières colorées) ;
//  - un souverain (le plus renommé, puis ses enfants en héritent), des chefs de village ;
//  - un village plein envoie un couple fonder une colonie plus loin, dans le même royaume.
const PLAN_EVERY = 1.5;   // secondes entre deux décisions de chantier
const MAX_HOUSES = 12;
const COLONIZE_EVERY = 8; // secondes entre deux envies de colonie (selon le peuple, entities/drives.js)
// Remparts : solidité d'un pan selon le peuple (pierre, plâtre, pieux…)
export const WALL_HP = { knight: 170, samurai: 140, goblin: 80, orc: 110, bear: 120, roman: 190, ottoman: 170, viking: 120, elf: 130, dwarf: 260, lizard: 110, egypt: 200, mongol: 70, undead: 150, demon: 140, insect: 160 };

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
    // chaque colonie a son propre tour (décalé au hasard) : jamais toutes dans le même pas
    for (const c of this.game.camps) {
      if (c.dead || !c.kingdom) continue;
      if (c._ct === undefined) c._ct = Math.random() * COLONIZE_EVERY;
      if ((c._ct -= dt) > 0) continue;
      c._ct = COLONIZE_EVERY / Math.max(0.05, laws.expand);
      if (laws.expand > 0) this.colonize(c);
    }
    if (this.t < PLAN_EVERY) return;
    this.t = 0;
    const g = this.game;
    for (const c of g.camps) {
      if (c.dead) continue;
      if (c.population === 0) { this.abandon(c); continue; }
      this.plan(c);
      if (c.walls) c.walls.sealed = this.sealed(c);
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
      if (c.site.age > 60 && c.site.work === 0) {
        (c.badSpots || (c.badSpots = new Set())).add(this.game.world.idx(c.site.tx, c.site.ty)); // on ne rebâtira plus là
        for (const [r, n] of Object.entries(BUILDINGS[c.site.kind].cost)) c.stock[r] += n;
        this.game.world.setObj(c.site.tx, c.site.ty, 0);
        c.site = null;
      } else this.ensureBuilder(c);
      return;
    }
    const pop = c.population, houses = c.count('house');
    // on garde de quoi bâtir la grande salle avant de multiplier les maisons
    // (seulement si la pierre de la salle est là : sinon on bâtit des maisons en attendant)
    const D = driveOf(c.type);
    const saving = !c.isVillage && pop >= 4 && c.stock.stone >= BUILDINGS.hall.cost.stone && c.stock.wood < BUILDINGS.hall.cost.wood + BUILDINGS.house.cost.wood;
    let kind = null;
    if (!c.isVillage && pop >= 4 && c.canAfford('hall')) kind = 'hall';
    else if (c.isVillage && pop >= 8 && !c.count('market') && this.game.tech.has(c.kingdom, 'market') && c.canAfford('market')) kind = 'market'; // un marché pour le commerce
    else if (houses < MAX_HOUSES && c.canAfford('house') && !saving && (houses < Math.ceil(pop / 3) + Math.round(D.build) || pop >= c.cap - 4)) kind = 'house';
    // un port pour prendre la mer : village côtier, ou royaume qui n'en a encore aucun
    let spot = null;
    if (!kind && (c.isVillage || (c.kingdom && c === c.kingdom.capital && pop >= 10)) && pop >= 6 && !c.count('port') && c.canAfford('port') && c.kingdom && (c._portT || 0) <= this.game.time) {
      const ports = this.game.navy.portsOf(c.kingdom).length;
      if (ports < 3 && (spot = this.findPortSpot(c))) kind = 'port';
      else c._portT = this.game.time + 40; // pas de rive utile : on réessaiera plus tard
    }
    if (!kind) { this.planWalls(c); return; }
    spot = spot || this.findSpot(c, kind);
    if (!spot) { if (kind === 'house') this.planWalls(c); return; }
    c.pay(kind);
    this.game.world.setObj(spot.tx, spot.ty, OBJ.site);
    c.site = { kind, tx: spot.tx, ty: spot.ty, work: 0, need: BUILDINGS[kind].work };
    if (kind === 'port') c.site.o = spot.o;
    this.ensureBuilder(c);
  }

  // Une case de rive dans le territoire, au bord d'une vraie mer (pas une mare), assez basse,
  // avec la terre derrière (pour embarquer) ; la jetée s'avance sur l'eau (o : vers +x -x +y -y).
  findPortSpot(c) {
    const w = this.game.world, N = this.game.navy;
    if (!w.sea || !N.seaSize) return null;
    const R = Math.ceil(c.radius) + 5, D = [[1, 0], [-1, 0], [0, 1], [0, -1]], cands = [];
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const tx = c.tx + dx, ty = c.ty + dy;
      if (tx < 3 || ty < 3 || tx >= w.w - 3 || ty >= w.h - 3) continue;
      const i = w.idx(tx, ty), t = TILES[w.tiles[i]];
      if (t.liquid || !t.walk || w.objs[i] || w.reserved.has(i) || w.levels[i] > 1 || c.badSpots?.has(i)) continue;
      const own = w.owner[i];
      if (own && own !== c.id) continue;
      for (let o = 0; o < 4; o++) {
        const [ox, oy] = D[o], j = w.idx(tx + ox, ty + oy), j2 = w.idx(tx + ox * 2, ty + oy * 2);
        if (!w.sea[j] || N.seaSize[w.sea[j]] < 40 || !w.sea[j2]) continue;
        if (!w.walkable(tx - ox + 0.5, ty - oy + 0.5)) continue;
        if (OBJECTS[w.objs[w.idx(tx - ox, ty - oy)]]?.building) continue;
        if (this.someoneOn(tx, ty)) continue;
        cands.push({ tx, ty, o, d: Math.hypot(dx, dy) });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => a.d - b.d);
    return pick(cands.slice(0, 4));
  }

  // Une case libre et plate autour du feu, sans coller un autre bâtiment (on garde des rues).
  // En pays de collines (aucune case plate), on se contente d'une case en pente, un peu plus loin.
  findSpot(c, kind) { return this.spotAround(c, kind, false) || this.spotAround(c, kind, true); }

  spotAround(c, kind, loose) {
    const w = this.game.world, lv = w.level(c.tx, c.ty);
    const rMax = Math.min(loose ? 10 : 8, 5 + Math.floor(c.buildings.length / 3) + (loose ? 3 : 0));
    for (let r = 2; r <= rMax; r++) {
      if (c.walls && r >= c.walls.R - 1) break; // on bâtit à l'abri des remparts
      const cands = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tx = c.tx + dx, ty = c.ty + dy;
        if (tx < 2 || ty < 2 || tx >= w.w - 2 || ty >= w.h - 2) continue;
        const i = w.idx(tx, ty), t = TILES[w.tiles[i]];
        // un buisson, une souche, des cailloux : on les dégage ; un arbre, un champ, un rocher : non
        const ob = OBJECTS[w.objs[i]];
        if (ob && (ob.solid || ob.building || ob.fire || ob.res.food || ob.key.startsWith('wheat'))) continue;
        if (t.liquid || w.reserved.has(i) || (!loose && Math.abs(w.levels[i] - lv) > 1) || c.badSpots?.has(i)) continue;
        const own = w.owner[i];
        if (own && own !== c.id && this.byId.get(own)?.kingdom !== c.kingdom) continue;
        let ok = true, stand = 0;
        for (const [nx, ny] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (w.walkable(tx + nx + 0.5, ty + ny + 0.5)) stand++;
        if (stand < 2) continue;
        if (this.someoneOn(tx, ty)) continue; // personne dessous
        for (let ny = -1; ny <= 1 && ok; ny++) for (let nx = -1; nx <= 1; nx++) {
          const j = w.idx(tx + nx, ty + ny), o = OBJECTS[w.objs[j]];
          if (o && (o.building || o.fire) && (nx || ny)) { ok = false; break; }
          if ((!nx || !ny) && (nx || ny) && (TILES[w.tiles[j]].liquid || (!loose && w.levels[j] !== w.levels[i]))) { ok = false; break; }
        }
        if (ok) cands.push({ tx, ty });
      }
      if (cands.length) return pick(cands);
    }
    return null;
  }

  // Quelqu'un se tient-il sur cette case ? (grille spatiale : pas de tour de toute la population)
  someoneOn(tx, ty) {
    for (const u of this.game.grid.query(tx + 0.5, ty + 0.5, 0.75, this.qa || (this.qa = []))) if (Math.floor(u.x) === tx && Math.floor(u.y) === ty) return true;
    return false;
  }

  // Un chantier sans assez de bâtisseurs : un adulte change de métier (un par tranche de 5 adultes).
  ensureBuilder(c) {
    const adults = [...c.members].filter((m) => m.alive && m.isCivilian && m.ageGroup === 'adult');
    const want = Math.min(3, 1 + Math.floor(adults.length / 5));
    if (adults.filter((m) => m.job === 'builder').length >= want) return;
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
    if (s.kind === 'wall' || s.kind === 'gate') { this.wallDone(c, s); return; }
    if (s.kind === 'port') {
      w.setObj(s.tx, s.ty, OBJ[`port_${c.type.id}_${s.o}`] || OBJ[`port_knight_${s.o}`]);
      c.buildings.push({ kind: 'port', tx: s.tx, ty: s.ty, o: s.o });
    } else {
      w.setObj(s.tx, s.ty, OBJ[`${s.kind}_${c.type.id}`] || OBJ[`${s.kind}_knight`]);
      c.buildings.push({ kind: s.kind, tx: s.tx, ty: s.ty });
    }
    c.site = null;
    if (s.kind !== 'wall' && s.kind !== 'gate') g.roads.street(c, s.tx, s.ty); // une rue jusqu'au feu
    const sx = (s.tx - s.ty) * 16, sy = (s.tx + s.ty + 1) * 8 - w.level(s.tx, s.ty) * 8;
    g.effects.dust(sx, sy, 16);
    g.effects.sparkle(sx, sy - 20, ['#ffe07a', '#ffffff', '#e0b23a'], 14);
    this.claim(c);
    if (s.kind === 'hall') g.bus.emit('realm', { kind: 'village', c, k: c.kingdom });
    if (s.kind === 'port') { g.navy.dockFleet(); g.bus.emit('realm', { kind: 'port', c, k: c.kingdom }); }
  }

  // ---------------------------------------------------------------- remparts
  // Un village bien bâti s'entoure d'un rempart carré (un losange à l'écran), à deux cases
  // de ses dernières maisons, avec une porte au milieu de chaque côté. Les bâtisseurs
  // l'élèvent pan par pan quand il n'y a pas de maison à bâtir ; une brèche se répare.
  ring(c, R) {
    const out = [];
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== R) continue;
      let o, gate = false;
      if (Math.abs(dx) === R && Math.abs(dy) === R) o = `c${(dx > 0 ? 1 : 0) + (dy > 0 ? 2 : 0)}`;
      else if (Math.abs(dy) === R) { o = 'u'; gate = dx === 0; }
      else { o = 'v'; gate = dy === 0; }
      // vers l'extérieur (pour savoir où se tiennent les assiégeants)
      out.push({ tx: c.tx + dx, ty: c.ty + dy, o, gate, nx: Math.abs(dx) === R ? Math.sign(dx) : 0, ny: Math.abs(dy) === R ? Math.sign(dy) : 0 });
    }
    // les portes d'abord : on garde toujours un passage
    return out.sort((a, b) => b.gate - a.gate);
  }

  planWalls(c) {
    const g = this.game, w = g.world;
    if (!c.walls) {
      if (!c.isVillage || c.count('house') < 3 || c.population < 8) return;
      let far = 2;
      for (const b of [...c.buildings, ...Object.values(c.piles)]) far = Math.max(far, Math.abs(b.tx - c.tx), Math.abs(b.ty - c.ty));
      const R = Math.max(5, far + 2);
      if (R > 9) return;
      const ring = this.ring(c, R).filter((t) => t.tx > 1 && t.ty > 1 && t.tx < w.w - 2 && t.ty < w.h - 2);
      c.walls = { R, ring, hp: new Map(), sealed: false, done: false };
    }
    if (c.site) return;
    const t = this.nextSegment(c);
    if (!t) return;
    const kind = t.gate ? 'gate' : 'wall';
    if (!c.canAfford(kind)) return;
    c.pay(kind);
    w.setObj(t.tx, t.ty, OBJ.site);
    c.site = { kind, tx: t.tx, ty: t.ty, work: 0, need: BUILDINGS[kind].work, seg: t };
    this.ensureBuilder(c);
  }

  // Le prochain pan à élever (ou une brèche à refermer), le plus près de `near` si donné.
  nextSegment(c, near = null) {
    const g = this.game, w = g.world;
    let best = null, bd = Infinity;
    for (const t of c.walls.ring) {
      const i = w.idx(t.tx, t.ty), o = OBJECTS[w.objs[i]];
      if (o && o.wall) continue;
      if (TILES[w.tiles[i]].liquid || w.reserved.has(i) || c.badSpots?.has(i)) continue;
      if (o && !o.pass && (o.solid || o.building || o.fire)) continue; // une maison, un tas : il bouche déjà (un arbre se traverse : on bâtit par-dessus)
      if (Math.abs(w.levels[i] - w.level(c.tx, c.ty)) > 1) continue;
      if (this.someoneOn(t.tx, t.ty)) continue;
      if (!near) return t;
      const d = Math.abs(t.tx - near.tx) + Math.abs(t.ty - near.ty);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  placeSegment(c, t) {
    const w = this.game.world, p = c.type.id;
    const key = t.gate ? `${c.siege ? 'gatec' : 'gate'}_${p}_${t.o}` : `wall_${p}_${t.o}`;
    w.setObj(t.tx, t.ty, OBJ[key] ?? OBJ[key.replace(p, 'knight')]);
    c.walls.hp.set(w.idx(t.tx, t.ty), Math.round((WALL_HP[p] || 120) * (c.kingdom ? c.kingdom.bonus.wall : 1))); // fortifications
    const sx = (t.tx - t.ty) * 16, sy = (t.tx + t.ty + 1) * 8 - w.level(t.tx, t.ty) * 8;
    this.game.effects.dust(sx, sy, 8);
  }

  wallDone(c, s) {
    const g = this.game, w = g.world;
    this.placeSegment(c, s.seg);
    c.site = null;
    // l'équipe élève tout un tronçon : jusqu'à deux pans voisins de plus, si le stock suit
    for (let k = 0; k < 2; k++) {
      const t = this.nextSegment(c, s.seg);
      if (!t || t.gate || Math.abs(t.tx - s.tx) + Math.abs(t.ty - s.ty) > 3 || !c.canAfford('wall')) break;
      c.pay('wall');
      this.placeSegment(c, t);
    }
    if (!c.walls.done && c.walls.ring.every((r) => OBJECTS[w.obj(r.tx, r.ty)]?.wall || !w.walkable(r.tx + 0.5, r.ty + 0.5))) {
      c.walls.done = true;
      g.bus.emit('realm', { kind: 'walls', c, k: c.kingdom });
    }
  }

  // Le village est-il fermé ? (plus aucune case du rempart où passer)
  sealed(c) {
    const w = this.game.world;
    return !!c.walls && c.walls.ring.every((t) => !w.walkable(t.tx + 0.5, t.ty + 0.5));
  }

  inside(u, c) { return !!c.walls && Math.max(Math.abs(Math.floor(u.x) - c.tx), Math.abs(Math.floor(u.y) - c.ty)) < c.walls.R; }

  // Fermer (siège) ou rouvrir les portes.
  setGates(c, closed) {
    c.siege = closed;
    if (!c.walls) return;
    const w = this.game.world;
    for (const t of c.walls.ring) {
      if (!t.gate) continue;
      const o = OBJECTS[w.obj(t.tx, t.ty)];
      if (!o || !o.gate) continue;
      w.setObj(t.tx, t.ty, OBJ[`${closed ? 'gatec' : 'gate'}_${o.people}_${t.o}`]);
    }
    c.walls.sealed = this.sealed(c);
  }

  // Le pan de rempart à abattre le plus proche d'un assiégeant, et où se tenir pour frapper.
  siegeSpot(c, u) {
    const w = this.game.world;
    let best = null, bd = Infinity;
    for (const t of c.walls.ring) {
      const o = OBJECTS[w.obj(t.tx, t.ty)];
      if (!o || !o.wall) continue;
      const x = t.tx + 0.5 + t.nx * 0.95, y = t.ty + 0.5 + t.ny * 0.95;
      if (!w.walkable(x, y)) continue;
      const d = Math.hypot(x - u.x, y - u.y) + (o.gate ? -1.5 : 0); // les portes cèdent plus vite
      if (d < bd) { bd = d; best = { t, x, y, c }; }
    }
    return best;
  }

  wallStands(s) { const o = OBJECTS[this.game.world.obj(s.t.tx, s.t.ty)]; return !!o && o.wall; }

  // Un coup de bélier, de hache ou d'épaule dans le rempart.
  hitWall(a) {
    const s = a.wallTarget, g = this.game, w = g.world;
    if (!s || !this.wallStands(s)) return;
    const c = s.c, i = w.idx(s.t.tx, s.t.ty), o = OBJECTS[w.objs[i]];
    const ka = a.home && a.home.kingdom; // génie : béliers
    const dmg = Math.round(((a.stats.damage[0] + a.stats.damage[1]) / 2) * a.damageMul * (o.gate ? 1.3 : 1) * (ka ? ka.bonus.siege : 1));
    const hp = (c.walls.hp.get(i) ?? (WALL_HP[o.people] || 120)) - dmg;
    const sx = (s.t.tx - s.t.ty) * 16, sy = (s.t.tx + s.t.ty + 1) * 8 - w.level(s.t.tx, s.t.ty) * 8;
    g.effects.dust(sx, sy - 6, 5);
    g.effects.sparks && g.effects.sparks(sx, sy - 10, 4);
    if (hp > 0) { c.walls.hp.set(i, hp); return; }
    // brèche !
    c.walls.hp.delete(i);
    w.setObj(s.t.tx, s.t.ty, 0);
    g.effects.dust(sx, sy, 26);
    g.shake && g.shake(5);
    c.walls.sealed = false;
    c.walls.done = false;
    g.effects.text(sx, sy - 30, o.gate ? 'La porte cède !' : 'Brèche !', '#ffb070', true);
    g.bus.emit('war', { kind: 'breach', c, u: a, k: a.home && a.home.kingdom, gate: !!o.gate });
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
    if (!c.dead) this.game.bands.makeRuin(c); // ses maisons s'écroulent (systems/Bands.js)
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
    if (killer && (killer.duel === u || killer.plotOn === k) && killer.alive) {
      killer.duel = null;
      if (killer.plotOn === k) { killer.plotOn = null; k.king = null; this.setRuler(k, killer); return; }
      k.king = null;
      killer.deeds.usurped = (killer.deeds.usurped || 0) + 1;
      this.setRuler(k, killer);
      this.game.nemesis.checkEpithet(killer);
      this.game.bus.emit('war', { kind: 'usurp', k, u: killer, old: u });
      return;
    }
    // l'aîné de ses enfants (adulte, toujours du royaume) hérite ; sinon le plus renommé
    // (un bâtard reconnu n'hérite pas ; ses frères peuvent contester le trône à l'héritier)
    const heirs = (u.children || []).filter((ch) => ch.alive && !ch.bastard && ch.ageGroup !== 'child' && ch.home && ch.home.kingdom === k);
    heirs.sort((a, b) => b.age - a.age);
    k.king = null;
    this.crown(k, heirs[0] || null, u);
    if (heirs[0] && k.king === heirs[0]) this.game.social.rivalry(k, heirs[0], u);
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
        const dream = (m) => (g.ambitions.wants(m, 'chief') ? 30 : 0);
        c.chief = all.sort((a, b) => this.score(b) + dream(b) - this.score(a) - dream(a))[0] || null;
      }
    }
  }

  // Un village qui grandit envoie un couple (et un éventuel enfant) fonder une colonie, selon
  // l'envie de son peuple (entities/drives.js) : les Romains essaiment partout, les hommes-ours
  // restent chez eux, gobelins et orcs n'attendent même pas d'avoir leur grande salle.
  colonize(c) {
    const k = c.kingdom, g = this.game, D = driveOf(c.type);
    // aucun plafond : un royaume s'étend tant qu'il trouve de la place (jusqu'à ses voisins) ;
    // un village enclavé (aucune place autour) ne recherche plus qu'une fois par an
    if (c.stock.food < 6 || (c._full && g.time < c._full)) return;
    if (!c.isVillage && !(D.early && c.population >= 9)) return;
    // pas besoin d'être plein : un peuple conquérant part dès que le village prend de l'ampleur
    let want = Math.max(7, Math.round(14 / D.expand)); // Romains dès 8 habitants, hommes-ours vers 23
    // monde bien peuplé (Population : g.crowd) : de petits villages essaiment quand même
    if (g.crowd > 0.6) want = Math.max(5, Math.round(want * 0.6));
    if (c.population < want) return;
    // un royaume en guerre garde ses gens ; sinon une chance par passage selon l'envie
    if (Math.random() > 0.22 * D.expand * (g.diplomacy.relationsOf(k).some((r) => r.state === 'war') ? 0.4 : 1)) return;
    const adults = [...c.members].filter((m) => m.alive && m.role === 'civilian' && m.ageGroup === 'adult' && m !== k.king && m !== c.chief && !m.task);
    const men = adults.filter((m) => m.persona.sex === 'male'), women = adults.filter((m) => m.persona.sex === 'female');
    if (!men.length || !women.length) return;
    // une ruine à reprendre (village mort) passe avant une terre vierge
    const spot = (Math.random() < 0.7 && g.bands.ruinSpot(c)) || this.colonySpot(c);
    if (!spot) { c._full = g.time + 60; return; }
    if (spot.ruin) g.bands.clearRuin(spot.ruin);
    // un rêveur qui veut son propre village part le premier, avec son conjoint
    const A = g.ambitions, dreamer = adults.find((m) => A.wants(m, 'found') && m.spouse && adults.includes(m.spouse));
    const founder = dreamer || pick(men), wife = dreamer ? dreamer.spouse : founder.spouse && women.includes(founder.spouse) ? founder.spouse : pick(women);
    const nc = new Camp(c.type, spot.tx, spot.ty, founder);
    nc.settle(g.world);
    nc.kingdom = k;
    nc.stock.food = 6;
    c.stock.food -= 6;
    // de quoi bâtir la première maison
    const wood = Math.min(8, Math.floor(c.stock.wood / 2));
    nc.stock.wood += wood;
    c.stock.wood -= wood;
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
    if (dreamer) nc.chief = dreamer;
    this.claim(nc);
    if (spot.ruin) g.bands.rebuilt(spot.ruin, nc);
    g.bus.emit('realm', { kind: 'colony', k, c: nc, from: c, u: founder });
  }

  // colonies vivantes rangées par carrés de 16 cases (refait au plus une fois par pas)
  campsNear(tx, ty, r) {
    const g = this.game;
    if (this._cgT !== g.time) {
      this._cgT = g.time;
      const m = (this._cg = new Map());
      for (const o of g.camps) if (!o.dead) { const key = (o.tx >> 4) * 4096 + (o.ty >> 4); let l = m.get(key); if (!l) m.set(key, (l = [])); l.push(o); }
    }
    for (let gx = (tx - r) >> 4; gx <= (tx + r) >> 4; gx++) for (let gy = (ty - r) >> 4; gy <= (ty + r) >> 4; gy++) {
      const l = this._cg.get(gx * 4096 + gy);
      if (l) for (const o of l) if (Math.hypot(o.tx - tx, o.ty - ty) < r) return true;
    }
    return false;
  }

  colonySpot(c) {
    const w = this.game.world, N = this.game.navy, home = N.isleAt(c.x, c.y);
    for (let tries = 0; tries < 90; tries++) {
      // plus de place sur l'île : on cherche plus loin, de l'autre côté de la mer (en navire)
      const R = driveOf(c.type).reach, far = tries >= 60, a = rand(0, Math.PI * 2), d = far ? rand(16, 45) : rand(R[0], R[1]);
      const tx = Math.floor(c.tx + Math.cos(a) * d), ty = Math.floor(c.ty + Math.sin(a) * d);
      if (tx < 4 || ty < 4 || tx >= w.w - 4 || ty >= w.h - 4) continue;
      const i = w.idx(tx, ty);
      if (w.objs[i] || !w.walkable(tx + 0.5, ty + 0.5) || !TILES[w.tiles[i]].grassy) continue;
      if (far && w.isle && (w.isle[i] === home || !c.kingdom || !N.canSail(c.kingdom, home, tx + 0.5, ty + 0.5))) continue;
      // jamais chez un autre royaume : on s'étend jusqu'à sa frontière
      const own = w.owner[i], oc = own && this.byId.get(own);
      if (oc && !oc.dead && oc.kingdom !== c.kingdom) continue;
      if (this.campsNear(tx, ty, Math.min(11, R[0]))) continue;
      // assez de place autour pour bâtir
      let free = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (w.walkable(tx + dx + 0.5, ty + dy + 0.5)) free++;
      if (free < 34) continue;
      return { tx, ty };
    }
    return null;
  }
}
