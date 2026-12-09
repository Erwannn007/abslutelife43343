// La faune : troupeaux sauvages qui broutent et fuient, meutes de loups qui chassent la nuit,
// chasseurs qui lancent l'épieu, bergers qui dressent les bêtes, les soignent (lait, œufs,
// laine), les mènent au pré et abattent le surplus ; chiens de garde contre les loups,
// chevaux qui tirent la charrue et portent les guerriers en campagne ; petits au printemps.
//
// Les animaux vivent dans game.animals (pas dans game.units) avec leur propre grille
// spatiale : leurs voisins (proies, loups, chiens) se lisent par this.grid, les gens par
// game.grid. Aucune boucle sur tous les animaux dans du code appelé par individu.
import { Animal, SPECIES } from '../entities/Animal.js';
import { SpatialGrid } from './SpatialGrid.js';
import { TILES } from '../world/tiles.js';
import { rand, pick } from '../core/rng.js';
import { SPRING, AUTUMN } from './Time.js';
import { CONFIG } from '../config.js';
import { laws } from '../core/laws.js';

const MAX_ANIMALS = 420;          // au plus, sauvages et domestiques (iPhone)
const LAND_PER_ANIMAL = 65;       // densité de la faune sauvage à la création du monde
const MIX = { deer: 0.22, boar: 0.13, wolf: 0.1, sheep: 0.16, cow: 0.1, horse: 0.12, chicken: 0.17 };
// ce que les loups attaquent ('young' : seulement les petits)
const PREY = { deer: 1, sheep: 1, chicken: 1, boar: 'young', cow: 'young', horse: 'young' };
const MEAT = ['#a01824', '#d02c36', '#e6dcc4'];
const ANIM = { idle: 'idle', eat: 'eat', sleep: 'sleep', walk: 'walk', flee: 'run', chase: 'run', follow: 'walk', feast: 'eat', home: 'walk' };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Fauna {
  constructor(game) {
    this.game = game;
    this.grid = new SpatialGrid(3);
    this.buf = [];
    this.caps = {};          // effectif sauvage visé par espèce (fixé à la création du monde)
    this.cells = {};         // cases favorables à chaque espèce (repeuplement)
    this.leaders = new Map(); // troupeau sauvage -> meneur
    this.byCamp = new Map();  // colonie -> ses bêtes
    this.herdN = 1;
    this.t = 0;
    game.bus.on('newYear', () => { this.year(); if (!game.clock.seasons) this.spring(); }); // sans saisons : les petits naissent une fois l'an
    game.bus.on('newSeason', (s) => { if (s === SPRING && game.clock.seasons) this.spring(); });
  }

  // ---------------------------------------------------------------- monde
  reset(world) {
    this.game.animals = [];
    this.caps = {};
    this.leaders.clear();
    this.byCamp.clear();
    this.herdN = 1;
    this.grid.resize(world.w, world.h);
    this.habitat(world);
  }

  // cases de chaque biome (pour peupler et repeupler) ; refait après une retouche de la carte
  habitat(world = this.game.world) {
    const by = {};
    for (let i = 0; i < world.w * world.h; i++) {
      const t = TILES[world.tiles[i]];
      if (!t.walk || world.objs[i] || world.levels[i] > 3) continue;
      (by[t.key] || (by[t.key] = [])).push(i);
    }
    this.cells = {};
    for (const [sp, S] of Object.entries(SPECIES)) if (S.biomes) this.cells[sp] = S.biomes.flatMap((b) => by[b] || []);
  }

  // Troupeaux sauvages répartis selon les biomes.
  populate() {
    const w = this.game.world;
    let land = 0;
    for (let i = 0; i < w.w * w.h; i++) if (TILES[w.tiles[i]].walk) land++;
    const total = Math.min(MAX_ANIMALS * 0.6, Math.round(land / LAND_PER_ANIMAL));
    for (const [sp, share] of Object.entries(MIX)) {
      const want = Math.round(total * share);
      let n = 0, tries = 0;
      while (n < want && tries++ < 80 && this.cells[sp] && this.cells[sp].length) {
        const i = pick(this.cells[sp]);
        n += this.spawnHerd(sp, (i % w.w) + 0.5, Math.floor(i / w.w) + 0.5);
      }
      this.caps[sp] = Math.max(3, n);
    }
  }

  spawnHerd(sp, x, y, size = 0) {
    const g = this.game, w = g.world, S = SPECIES[sp], herd = this.herdN++;
    const k = size || Math.round(rand(S.herd[0], S.herd[1]));
    const coat = (Math.random() * 8) | 0;
    let n = 0;
    for (let j = 0; j < k; j++) {
      const p = w.nearestWalkable(x + rand(-1.5, 1.5), y + rand(-1.5, 1.5), 2);
      if (!p) continue;
      const young = k > 2 && j === k - 1 && Math.random() < 0.6;
      const a = this.add(new Animal(sp, p.x, p.y, { herd, male: j === 0 ? true : j === 1 ? false : undefined, age: young ? rand(0.1, 0.8) : undefined, coat: coat + (Math.random() < 0.25 ? 1 : 0) }));
      a.hx = x; a.hy = y;
      n++;
    }
    return n;
  }

  add(a) {
    a.gz = this.game.world.groundZ(a.x, a.y);
    this.game.animals.push(a);
    return a;
  }

  // Un animal posé par le joueur (outil) : sauvage, dans un petit troupeau.
  place(sp, x, y) {
    const w = this.game.world, p = w.nearestWalkable(x, y, 2);
    if (!p || this.game.animals.length >= MAX_ANIMALS) return null;
    // il rejoint un troupeau de son espèce tout proche, sinon il en fonde un
    let herd = 0;
    for (const o of this.grid.query(p.x, p.y, 4, this.buf)) if (o.species === sp && !o.camp && o.alive) { herd = o.herd; break; }
    const a = this.add(new Animal(sp, p.x, p.y, { herd: herd || this.herdN++, age: rand(1.5, 5) }));
    a.hx = p.x; a.hy = p.y;
    this.caps[sp] = Math.max(this.caps[sp] || 0, this.count(sp) + 1);
    this.game.effects.dust(a.sx, a.sy, 6);
    return a;
  }

  count(sp) { let n = 0; for (const a of this.game.animals) if (a.alive && !a.camp && a.species === sp) n++; return n; }

  // ---------------------------------------------------------------- pas de simulation
  update(dt) {
    const g = this.game, A = g.animals;
    if (!g.world) return;
    this.grid.rebuild(A);
    this.pathBudget = 6; // chemins A* calculés par pas de simulation
    this.t += dt;
    if (this.t >= 1) { this.t = 0; this.census(); }
    for (let i = 0; i < A.length; i++) this.step(A[i], dt);
    const ct = CONFIG.UNITS.corpseTime;
    let n = 0;
    for (let i = 0; i < A.length; i++) { const a = A[i]; if (!a.remove && (a.alive || a.deadTime <= ct)) A[n++] = a; }
    A.length = n;
  }

  // Une fois par seconde : meneurs des troupeaux, bêtes de chaque colonie, bêtes abandonnées.
  census() {
    const g = this.game;
    this.leaders.clear();
    for (const list of this.byCamp.values()) list.length = 0;
    for (const c of g.camps) { c._herd = null; c._sex = null; c._horses = 0; }
    let lost = null;
    const live = new Set();
    for (const c of g.camps) if (!c.dead) live.add(c);
    for (const a of g.animals) {
      if (!a.alive) continue;
      if (a.camp) {
        const c = a.camp;
        if (!live.has(c)) {
          // la colonie a disparu : ses bêtes retournent à l'état sauvage
          if (!lost) lost = new Map();
          if (!lost.has(c)) lost.set(c, this.herdN++);
          a.camp = null; a.herd = lost.get(c); a.hx = a.x; a.hy = a.y; a.follow = null;
          if (a.species === 'dog') { a.species = 'wolf'; }
          a.refresh();
        } else {
          let list = this.byCamp.get(c);
          if (!list) this.byCamp.set(c, (list = []));
          list.push(a);
          const h = c._herd || (c._herd = {});
          h[a.species] = (h[a.species] || 0) + 1;
          if (!a.young) { const sx = c._sex || (c._sex = {}); sx[a.species] = (sx[a.species] || 0) | (a.male ? 1 : 2); } // mâle 1, femelle 2
          if (a.species === 'horse' && !a.young) c._horses++;
          continue;
        }
      }
      if (!this.leaders.has(a.herd)) this.leaders.set(a.herd, a);
    }
    for (const [c, list] of this.byCamp) if (!list.length) this.byCamp.delete(c);
  }

  step(a, dt) {
    if (a.rider) { this.carry(a, dt); return; }
    if (!a.alive) {
      a.deadTime += dt;
      if (!a.still && a.tick(dt)) a.still = true;
      return;
    }
    if (a.state === 'attack') {
      a.vx = a.vy = 0;
      if (!a.hitDone && a.frame >= 3) { a.hitDone = true; this.bite(a); }
      if (a.tick(dt)) this.afterAttack(a);
      this.move(a, dt);
      return;
    }
    if (a.state === 'hurt') {
      a.vx = a.vy = 0;
      if (a.tick(dt)) this.set(a, 'idle', 0.2);
      return;
    }
    a.think -= dt;
    if (a.think <= 0) {
      // bêtes au calme (broutent, dorment) : réfléchissent moins souvent
      const calm = a.state === 'idle' || a.state === 'eat' || a.state === 'sleep';
      a.think = (calm ? 0.8 : 0.45) + Math.random() * 0.4; this.decide(a);
    }
    this.act(a, dt);
    this.move(a, dt);
    a.tick(dt);
  }

  // Monté : le cheval est là où est son cavalier, et va à son pas.
  carry(a, dt) {
    const u = a.rider;
    if (!a.alive || !u.alive || u.remove || u.aboard || u.mount !== a) { this.dismount(a); return; }
    a.x = u.x; a.y = u.y; a.gz = u.gz; a.dir = u.dir;
    const run = u.vx || u.vy, want = run ? 'run' : 'idle';
    if (a.anim !== want) a.setAnim(want);
    a.vx = a.vy = 0;
    a.tick(dt);
    // la colonie du cavalier change (conquête, exil) : le cheval le suit
    if (u.home && !u.home.dead && a.camp !== u.home) a.camp = u.home;
  }

  // Le cavalier met pied à terre (mort, embarquement) : le cheval reste là, puis rentre.
  dismount(a) {
    const u = a.rider;
    a.rider = null;
    if (u && u.mount === a) u.mount = null;
    if (a.alive) { a.follow = null; a.mountFor = null; this.set(a, 'idle', 1.5); }
  }

  set(a, state, t = 0) {
    a.state = state;
    a.stateT = t;
    a.setAnim(ANIM[state] || 'idle');
    if (state === 'idle' || state === 'eat' || state === 'sleep') { a.vx = a.vy = 0; }
  }

  // ---------------------------------------------------------------- décisions
  decide(a) {
    const g = this.game, S = a.S, night = g.clock.isNight;
    // tenu par le berger (on le trait, on le dresse) : il attend sagement
    if (a.heldUntil > g.time) { if (a.state !== 'idle' && a.state !== 'eat') this.set(a, 'eat', 1); return; }
    const fear = this.danger(a);
    if (fear) { this.flee(a, fear.x, fear.y); return; }
    if (a.state === 'flee' && a.stateT > 0) return;
    // le sanglier blessé charge celui qui l'a frappé
    if (S.fierce && a.foe && a.foe.alive && a.foeT > g.time && dist(a, a.foe) < 6) { this.chase(a, a.foe); return; }
    if (S.predator && this.predate(a, night)) return;
    if (a.state === 'chase' || a.state === 'feast') this.set(a, 'idle', 0.5);
    // suit son berger, ou le chasseur pour un chien
    if (a.follow) {
      const f = a.follow;
      // cheval de bât : il suit le marchand le temps de son voyage
      const keep = a.mountFor ? a.mountFor === f && f.alive && !f.mount && !f.aboard && f.home === a.camp : f.alive && dist(a, f) < 30 && (a.species === 'dog' ? f.task && (f.task.kind === 'hunt' || f.task.kind === 'butcher')
        : a.caravan ? !!(f.task && f.task.trade) : !(a.camp && dist(a, a.camp) < 3));
      if (keep) { if (a.state !== 'follow') this.set(a, 'follow'); return; }
      a.follow = null; a.caravan = false; a.mountFor = null;
    }
    if ((a.state === 'idle' || a.state === 'eat') && a.stateT > 0) return;
    if (a.state === 'walk' || a.state === 'home') return;
    if (a.state === 'sleep' && (night || a.stateT > 0)) return;
    // la nuit : les bêtes domestiques rentrent près du feu et dorment ; les sauvages dorment
    // là où elles sont (les loups, eux, rôdent)
    if (night && a.species !== 'wolf') {
      if (a.camp && dist(a, a.camp) > 2.8) { this.walkTo(a, a.camp.x + rand(-1.8, 1.8), a.camp.y + rand(-1.8, 1.8), 'home'); return; }
      this.set(a, 'sleep', rand(3, 6));
      return;
    }
    this.wander(a);
  }

  // Qui fait peur : les gens (bêtes sauvages), les loups (proies), les chiens (loups).
  danger(a) {
    const g = this.game, S = a.S;
    if (a.species === 'dog' || (S.fierce && a.state === 'chase')) return null;
    if (a.species === 'wolf') {
      for (const o of this.grid.query(a.x, a.y, 4, this.buf)) if (o.species === 'dog' && o.alive) return o;
      if (a.state === 'chase' && a.target && dist(a, a.target) < 2.5) return null; // emporté par la chasse
    } else if (PREY[a.species] || a.species === 'horse' || a.species === 'cow') {
      for (const o of this.grid.query(a.x, a.y, a.camp ? 3.5 : 4.5, this.buf)) {
        if (o.species === 'wolf' && o.alive && !o.camp && (o.state === 'chase' || dist(a, o) < 2.5) && (PREY[a.species] === 1 || a.young || o.target === a)) return o;
      }
    }
    if (a.camp || !S.shy) return null;
    let best = null, bd = S.shy;
    for (const u of g.grid.query(a.x, a.y, S.shy, this.buf)) {
      if (!u.alive || u === a.calmBy) continue;
      // le chasseur qui le traque approche à pas de loup : on ne le sent que tout près
      const d = dist(a, u) * (u === a.hunter && a.state !== 'flee' ? 2 : 1);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  flee(a, fx, fy) {
    const dx = a.x - fx, dy = a.y - fy, d = Math.hypot(dx, dy) || 1;
    // à l'opposé du danger, en évitant de foncer dans un bosquet (on essaie un peu de biais)
    const an = Math.atan2(dy, dx);
    let goal = null, best = 1e9;
    for (const k of [0, 0.5, -0.5, 1, -1]) {
      const x = a.x + Math.cos(an + k) * 6, y = a.y + Math.sin(an + k) * 6;
      const sc = this.crowd(x, y) * 2 + Math.abs(k) * 3 + (this.clear(this.game.world, a.x, a.y, x, y) ? 0 : 4);
      if (sc < best) { best = sc; goal = { x, y }; }
      if (sc === 0) break;
    }
    a.goal = goal;
    if (a.state !== 'flee') this.set(a, 'flee', rand(2.2, 3.4));
    else a.stateT = Math.max(a.stateT, 1.2);
  }

  // cases bloquées (arbres, rochers, eau) autour d'un point : 0 = à découvert, 9 = muré
  crowd(x, y) {
    const w = this.game.world;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!w.walkable(x + dx, y + dy)) n++;
    return n;
  }

  // un but de promenade autour de (x, y) : on préfère les clairières et les lisières
  openSpot(x, y, r) {
    let bx = x, by = y, best = 1e9;
    for (let i = 0; i < 4; i++) {
      const px = x + rand(-r, r), py = y + rand(-r, r), sc = this.crowd(px, py);
      if (sc < best) { best = sc; bx = px; by = py; }
      if (sc <= 1) break;
    }
    return [bx, by];
  }

  walkTo(a, x, y, state = 'walk') {
    const w = this.game.world;
    if (!w.walkable(x, y)) { const p = w.nearestWalkable(x, y, 2); if (!p) { this.set(a, 'idle', rand(1, 3)); return; } x = p.x; y = p.y; }
    a.goal = { x, y };
    a.progT = null; a._path = null;
    this.set(a, state);
  }

  wander(a) {
    const r = Math.random();
    if (r < 0.3) { this.set(a, 'eat', rand(2.5, 6)); return; }
    if (r < 0.5) { this.set(a, 'idle', rand(1.5, 4)); return; }
    if (a.camp) {
      // au pré, autour du village (les poules restent près des maisons)
      const c = a.camp, [r0, r1] = a.species === 'chicken' ? [1.2, 3.2] : a.species === 'dog' ? [1, 4.5] : [2.6, 6.5];
      const an = rand(0, Math.PI * 2), k = rand(r0, r1);
      this.walkTo(a, c.x + Math.cos(an) * k, c.y + Math.sin(an) * k);
      return;
    }
    const lead = this.leaders.get(a.herd);
    if (!lead || lead === a) {
      // le meneur : son territoire dérive lentement
      if (a.hx == null) { a.hx = a.x; a.hy = a.y; }
      const w = this.game.world;
      a.hx = Math.max(2, Math.min(w.w - 2, a.hx + rand(-0.8, 0.8)));
      a.hy = Math.max(2, Math.min(w.h - 2, a.hy + rand(-0.8, 0.8)));
      // le territoire glisse vers le découvert : la harde ne s'enfonce pas dans les fourrés
      if (this.crowd(a.hx, a.hy) >= 4) { const [ox, oy] = this.openSpot(a.hx, a.hy, 4); a.hx += (ox - a.hx) * 0.5; a.hy += (oy - a.hy) * 0.5; }
      const [gx, gy] = this.openSpot(a.hx, a.hy, 5);
      this.walkTo(a, gx, gy);
    } else { const [gx, gy] = this.openSpot(lead.x, lead.y, 2.2); this.walkTo(a, gx, gy); }
  }

  // ---------------------------------------------------------------- prédateurs (loups, chiens)
  predate(a, night) {
    const g = this.game;
    if (a.state === 'feast' && a.stateT > 0) return true;
    if (a.species === 'dog') {
      // le gibier de son chasseur, sinon les loups qui rôdent autour du troupeau
      const f = a.follow, T = f && f.task;
      if (T && T.animal && T.animal.alive && T.kind === 'hunt' && dist(a, T.animal) < 10) { this.chase(a, T.animal); return true; }
      for (const o of this.grid.query(a.x, a.y, 7, this.buf)) if (o.species === 'wolf' && o.alive && !o.camp) { this.chase(a, o); return true; }
      return false;
    }
    if (a.camp) return false;
    if (a.state === 'chase' && a.target && a.target.alive && a.chaseT > 0) return true;
    if (a.state === 'chase' && a.target && !a.target.alive && !a.target.remove && dist(a, a.target) < 8) { this.feast(a, a.target); return true; }
    if (g.time < (a.fed || 0)) return false;
    // la meute suit son meneur
    const lead = this.leaders.get(a.herd);
    if (lead && lead !== a && lead.state === 'chase' && lead.target && lead.target.alive) { this.chase(a, lead.target); return true; }
    if (!night && Math.random() < 0.7) return false; // ils chassent surtout la nuit
    const prey = this.findPrey(a);
    if (prey) { this.chase(a, prey); return true; }
    return false;
  }

  findPrey(a) {
    let best = null, bd = 1e9;
    for (const o of this.grid.query(a.x, a.y, 11, this.buf)) {
      const p = PREY[o.species];
      if (!p || !o.alive || o.rider || (p === 'young' && !o.young)) continue;
      // près du feu, les gens font peur aux loups : seules les bêtes égarées sont en danger
      if (o.camp && dist(o, o.camp) < 5.5) continue;
      const d = dist(a, o) + (o.camp ? 3 : 0);
      if (d < bd) { bd = d; best = o; }
    }
    // une bête gardée par un chien : les loups n'osent pas
    if (best && best.camp) for (const o of this.grid.query(best.x, best.y, 6, this.buf)) if (o.species === 'dog' && o.alive && o.camp === best.camp) return null;
    return best;
  }

  chase(a, t) {
    if (a.state !== 'chase' || a.target !== t) { a.target = t; a.chaseT = 12; this.set(a, 'chase'); }
  }

  feast(a, corpse) {
    a.target = corpse;
    a.goal = { x: corpse.x, y: corpse.y };
    this.set(a, 'feast', rand(6, 10));
    a.fed = this.game.time + rand(50, 90);
  }

  startAttack(a, t) {
    a.target = t;
    a.state = 'attack';
    a.hitDone = false;
    a.setAnim('attack', true);
    a.face(t.x - a.x, t.y - a.y);
  }

  // morsure, coup de boutoir
  bite(a) {
    const t = a.target;
    if (!t || !t.alive || dist(a, t) > 1.6) return;
    const S = a.S, n = (S.predator || S.fierce || 3) * rand(0.8, 1.25) * (a.young ? 0.4 : 1);
    this.damage(t, n, a);
  }

  afterAttack(a) {
    const t = a.target;
    if (t && t.alive && (a.S.predator || a.S.fierce)) { a.state = 'chase'; a.setAnim('run'); return; }
    if (a.species === 'wolf' && t && !t.alive && t.animal) { this.feast(a, t); return; }
    this.set(a, 'idle', rand(0.5, 1.5));
  }

  // Coup reçu par un animal (ou par un chasseur chargé par un sanglier).
  damage(t, n, by) {
    const g = this.game, fx = g.effects;
    if (!t.animal) {
      // un chasseur blessé : jamais tué par une bête (la chasse reste un métier)
      t.hp = Math.max(1, t.hp - n);
      t.flash = 0.15;
      t.sinceHit = 0;
      if (t.hurt) t.hurt();
      fx.blood(t.sx, t.sy - 8, 0, 0.3, 5);
      return;
    }
    t.hp -= n;
    t.flash = 0.12;
    fx.blood(t.sx, t.sy - 6, 0, 0.3, 6);
    if (t.hp <= 0) { this.kill(t, by); return; }
    t.foe = by;
    t.foeT = g.time + 8;
    if (t.S.fierce && by) this.chase(t, by);                 // le sanglier se retourne
    else if (t.species === 'dog' && by && by.animal) this.chase(t, by);
    else if (by) this.flee(t, by.x, by.y);
  }

  kill(t, by, quiet = false) {
    const g = this.game;
    t.alive = false;
    t.state = 'dead';
    t.vx = t.vy = 0;
    t.deadTime = 0;
    t.follow = null;
    t.setAnim('die', true);
    if (!quiet) g.effects.blood(t.sx, t.sy - 6, 0, 0.3, 10);
    // des loups ont égorgé une bête du village (une fois par an et par colonie dans la chronique)
    if (t.camp && by && by.species === 'wolf') {
      const c = t.camp, Y = g.clock.year;
      if (c._wolvesY !== Y) { c._wolvesY = Y; g.bus.emit('fauna', { kind: 'wolves', c, what: t.name.toLowerCase(), art: t.male || t.young ? 'un' : 'une', species: t.species }); } // les petits (faon, agneau…) sont tous au masculin
    }
  }

  // ---------------------------------------------------------------- mouvements
  act(a, dt) {
    const S = a.S;
    switch (a.state) {
      case 'walk': case 'home':
        if (this.goTo(a, a.goal.x, a.goal.y, S.speed * (a.young ? 1.2 : 1), 0.35)) this.set(a, Math.random() < 0.55 ? 'eat' : 'idle', rand(2, 5));
        break;
      case 'flee':
        a.stateT -= dt;
        if (this.goTo(a, a.goal.x, a.goal.y, S.run, 0.4) || a.stateT <= 0) this.set(a, 'idle', rand(0.5, 1.5));
        break;
      case 'chase': {
        const t = a.target;
        a.chaseT -= dt;
        if (!t || !t.alive || a.chaseT <= 0) {
          if (a.chaseT <= 0) a.fed = this.game.time + rand(15, 30); // bredouille : il se repose un peu
          if (!(t && !t.alive && a.species === 'wolf')) this.set(a, 'idle', 1);
          break;
        }
        if (dist(a, t) < 0.95) this.startAttack(a, t);
        else this.goTo(a, t.x, t.y, S.run * (a.young ? 0.7 : 1), 0.8);
        break;
      }
      case 'follow': {
        const f = a.follow;
        if (!f) { this.set(a, 'idle', 1); break; }
        const d = dist(a, f);
        if (d > 1.5) { this.goTo(a, f.x, f.y, d > 4 ? S.run : Math.max(S.speed * 1.4, 1.3), 1.1); if (a.anim !== 'walk' && a.anim !== 'run') a.setAnim('walk'); }
        else { a.vx = a.vy = 0; if (a.anim !== 'idle') a.setAnim('idle'); }
        break;
      }
      case 'feast': {
        const t = a.target;
        if (!t || t.remove) { this.set(a, 'idle', 1); break; }
        if (dist(a, t) > 0.9) { this.goTo(a, t.x, t.y, S.speed * 1.5, 0.8); if (a.anim !== 'walk') a.setAnim('walk'); break; }
        a.vx = a.vy = 0;
        if (a.anim !== 'eat') a.setAnim('eat');
        a.face(t.x - a.x, t.y - a.y);
        a.stateT -= dt;
        if (a.stateT <= 0) this.set(a, 'idle', 2);
        break;
      }
      default:
        a.vx = a.vy = 0;
        a.stateT -= dt;
    }
  }

  // Vers un point : tout droit si la voie est libre, sinon par un chemin de case en case
  // (A* court, budget par pas) qui contourne arbres, rochers et maisons. Coincé : on abandonne.
  goTo(a, x, y, sp, near) {
    const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy);
    if (d <= near) { a.vx = a.vy = 0; a._path = null; return true; }
    const g = this.game, now = g.time, w = g.world;
    if (a.progT == null || d < a.progD - 0.2) { a.progD = d; a.progT = now; a._stall = false; }
    else if (now - a.progT > 3) { a.progT = null; a.vx = a.vy = 0; a._path = null; return true; }
    else if (now - a.progT > 0.9 && !a._stall) { a._stall = true; a._pathT = -99; } // il frotte : on cherche un chemin
    // le but a bougé d'une case (proie, berger) ou la voie est barrée : chemin recalculé
    const moved = !a._path || Math.abs(x - a._gx) + Math.abs(y - a._gy) > 1;
    if ((moved || a._stall) && now - (a._pathT ?? -99) > 0.6) {
      a._pathT = now; a._gx = x; a._gy = y;
      if (d < 1.2 || this.clear(w, a.x, a.y, x, y)) a._path = [];
      else if (this.pathBudget > 0) { this.pathBudget--; a._path = w.findPath(a.x, a.y, x, y, 600) || []; a._stall = false; }
    }
    let tx = x, ty = y;
    const P = a._path;
    while (P && P.length) {
      const p = P[0];
      if (P.length > 1 && Math.hypot(p.x - a.x, p.y - a.y) < 0.45) { P.shift(); continue; }
      if (P.length === 1) { P.length = 0; break; } // dernière case : on vise le point exact
      tx = p.x; ty = p.y;
      break;
    }
    const ex = tx - a.x, ey = ty - a.y, e = Math.hypot(ex, ey) || 1;
    a.vx = (ex / e) * sp;
    a.vy = (ey / e) * sp;
    a.face(ex, ey);
    return false;
  }

  // la ligne droite est-elle praticable (un point tous les demi-pas) ?
  clear(w, x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d * 2.5);
    for (let i = 1; i <= n; i++) { const k = i / n; if (!w.walkable(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)) return false; }
    return true;
  }

  move(a, dt) {
    const w = this.game.world;
    if (!w.walkable(a.x, a.y)) {
      const out = w.nearestWalkable(a.x, a.y, 3);
      if (out) { const dx = out.x - a.x, dy = out.y - a.y, d = Math.hypot(dx, dy) || 1, st = Math.min(d, 3 * dt); a.x += (dx / d) * st; a.y += (dy / d) * st; }
    }
    if (a.vx || a.vy) {
      const st = w.steer(a.x, a.y, a.vx, a.vy, a.side || 1);
      if (st) { a.vx = st[0]; a.vy = st[1]; if (st[2]) a.side = st[2]; }
      const nx = a.x + a.vx * dt, ny = a.y + a.vy * dt;
      if (w.walkable(nx, ny)) { a.x = nx; a.y = ny; }
      else if (w.walkable(nx, a.y)) a.x = nx;
      else if (w.walkable(a.x, ny)) a.y = ny;
    }
    a.gz += (w.groundZ(a.x, a.y) - a.gz) * Math.min(1, dt * 14);
    w.clampEntity(a);
  }

  // ---------------------------------------------------------------- les gens et les bêtes
  // Bêtes d'une colonie (recensées chaque seconde).
  herdOf(c) { return this.byCamp.get(c) || []; }
  // Combien de bêtes une colonie peut nourrir.
  capOf(c) { return Math.floor((4 + c.population * 0.6) * (c.kingdom ? c.kingdom.bonus.herd : 1)) + (c.type && c.type.horseFolk ? 10 : c.type && c.type.riders ? 4 : 0); }
  // Bêtes d'une espèce qu'une colonie garde au plus (les peuples cavaliers veulent des chevaux).
  maxOf(c, sp) {
    const S = SPECIES[sp], m = S.max || 4;
    if (sp !== 'horse' || !c || !c.type) return m;
    return c.type.horseFolk ? 16 : c.type.riders ? 8 : m;
  }

  herdLabel(c) {
    const h = c._herd;
    if (!h) return '';
    return Object.entries(h).map(([sp, n]) => `${n} ${n > 1 ? SPECIES[sp].plural : SPECIES[sp].names[1].toLowerCase()}`).join(', ');
  }

  // une bête sauvage autour de la colonie, la plus proche de l'ouvrier (bonus : préférence)
  findWild(c, u, ok, R, bonus = null) {
    let best = null, bd = 1e9;
    for (const a of this.grid.query(c.x, c.y, R, this.buf)) {
      if (a.camp || !a.alive || !ok(a)) continue;
      const d = dist(a, u) - (bonus ? bonus(a) : 0);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  // Chasseur : cerfs et sangliers, à l'épieu ; un chien du village l'accompagne.
  hunterTask(u) {
    const c = u.home, g = this.game;
    const prey = this.findWild(c, u, (a) => a.S.game && !(a.hunter && a.hunter !== u && a.hunter.alive && a.hunter.task && a.hunter.task.animal === a), 22);
    if (!prey) return null;
    prey.hunter = u;
    const dog = this.herdOf(c).find((a) => a.species === 'dog' && !a.young && !a.follow);
    if (dog) dog.follow = u;
    return { kind: 'hunt', fauna: true, animal: prey, x: prey.x, y: prey.y, anim: 'attack', time: 0.6, near: 4 };
  }

  // Berger : produits (lait, œufs, laine), surplus à l'abattoir, bêtes sauvages à dresser, garde.
  herderTask(u) {
    const c = u.home, g = this.game, now = g.time, herd = this.herdOf(c), h = c._herd || {};
    for (const a of herd) {
      const P = a.S.product;
      if (!P || a.young || !a.alive || a.rider || (P.female && a.male) || (a.ready || 0) > now || a.heldUntil > now) continue;
      return { kind: 'tend', fauna: true, animal: a, x: a.x, y: a.y, anim: 'gather', time: 3, near: 0.5 };
    }
    // trop de bêtes d'une espèce (ou la salaison d'automne) : on en abat une, la plus vieille
    for (const sp in h) {
      const S = SPECIES[sp], max = this.maxOf(c, sp), autumn = g.clock.season === AUTUMN && h[sp] >= max - 1 && c._saltY !== g.clock.year && sp !== 'dog' && sp !== 'horse';
      if (h[sp] <= max && !autumn) continue;
      const males = herd.filter((a) => a.species === sp && a.male && !a.young).length;
      const v = herd.filter((a) => a.species === sp && !a.young && !a.rider && !a.mountFor && (males > 1 || !a.male)).sort((a, b) => b.age - a.age)[0];
      if (!v) continue;
      if (autumn) c._saltY = g.clock.year;
      return { kind: 'cull', fauna: true, animal: v, x: v.x, y: v.y, anim: 'attack', time: 0.7, near: 0.5 };
    }
    // une bête sauvage à dresser (moutons, vaches, chevaux, poules, et les louveteaux)
    let n = 0;
    for (const sp in h) n += h[sp];
    if (n < this.capOf(c)) {
      // d'abord le mâle ou la femelle qui manque au troupeau (pour qu'il ait des petits)
      const sx = c._sex || {};
      const want = (a) => { const k = a.young ? 0 : a.male ? 1 : 2, have = sx[a.species === 'wolf' ? 'dog' : a.species] || 0; return h[a.species] ? (k && !(have & k) ? 14 : 4) : 0; };
      const t = this.findWild(c, u, (a) => (a.S.tamable && (h[a.species] || 0) < this.maxOf(c, a.species)) || (a.species === 'wolf' && a.young && (h.dog || 0) < 2), 18, want);
      if (t) return { kind: 'tame', fauna: true, animal: t, x: t.x, y: t.y, anim: 'gather', time: 3.5, near: 0.5 };
    }
    if (herd.length) { const a = pick(herd); if (a.rider) return null; return { kind: 'watch', fauna: true, animal: a, x: a.x, y: a.y, anim: 'idle', time: rand(4, 8), near: 1.4 }; }
    return null;
  }

  // Le but bouge avec l'animal ; false = la tâche n'a plus de sens.
  track(u, T) {
    const a = T.animal, g = this.game;
    if (!a || a.remove) return false;
    if (T.kind === 'lead') { T.x = u.home.x; T.y = u.home.y; return a.alive; }
    if (T.kind === 'hunt' && !a.alive) Object.assign(T, { kind: 'butcher', anim: 'gather', time: 2.5, near: 0.5 });
    if (T.kind === 'butcher') { if (a.alive) return false; }
    else if (!a.alive) return false;
    if (T.kind === 'tame' && a.camp) return false;
    if (T.kind === 'hunt' && u.home && dist(a, u.home) > 30) return false;
    const d = dist(u, a) || 1;
    if (T.kind === 'hunt') { T.x = a.x; T.y = a.y; return true; }
    // on se place à côté de la bête, qui attend qu'on s'occupe d'elle
    T.x = a.x + ((u.x - a.x) / d) * 0.75;
    T.y = a.y + ((u.y - a.y) / d) * 0.75;
    if (d < 5 && a.alive && T.kind !== 'cull') { a.heldUntil = g.time + 1.2; a.calmBy = u; }
    if (d < 2.5 && T.kind === 'cull') a.heldUntil = g.time + 1.2;
    return true;
  }

  // Le geste est fait ; true = la tâche continue (épieu lancé, bête à ramener).
  finish(u, T) {
    const a = T.animal, g = this.game, now = g.time, fx = g.effects;
    switch (T.kind) {
      case 'hunt':
        if (a.alive && dist(u, a) < 6.5) {
          a.hunter = u;
          g.projectiles.launch(u, { x: a.x + a.vx * 0.3, y: a.y + a.vy * 0.3 }, {
            kind: 'spear', speed: 9, arc: true,
            onLand: (p) => { if (a.alive && Math.hypot(a.x - p.x, a.y - p.y) < 1) this.damage(a, rand(14, 24), u); else fx.dust((p.x - p.y) * 16, (p.x + p.y) * 8 - g.world.groundZ(p.x, p.y), 4); },
          });
        }
        return true;
      case 'butcher':
        a.remove = true;
        fx.bits(a.sx, a.sy - 4, MEAT, 8);
        u.loadN = a.S.meat * (a.young ? 0.5 : 1) | 0 || 1;
        u.setLoad('food');
        u.deeds.hunt = (u.deeds.hunt || 0) + 1;
        return false;
      case 'tend': {
        const P = a.S.product;
        a.ready = now + P.every * rand(0.8, 1.25);
        a.heldUntil = 0;
        u.loadN = P.n;
        u.setLoad(P.res);
        fx.bits(a.sx, a.sy - 6, P.res === 'wool' ? ['#fffaee', '#e8e0cc'] : a.species === 'chicken' ? ['#fbf4e2', '#e6dcc4'] : ['#ffffff', '#f2f2ea'], 6);
        return false;
      }
      case 'tame':
        a.heldUntil = 0;
        if (Math.random() < (a.species === 'wolf' ? 0.5 : 0.75)) {
          this.tame(a, u.home);
          a.follow = u;
          fx.heart(a.sx, a.sy - 4, '#ffe07a', 14);
          Object.assign(T, { kind: 'lead', anim: 'idle', time: 0.3, near: 1.8, x: u.home.x, y: u.home.y });
          return true;
        }
        a.calmBy = null;
        this.flee(a, u.x, u.y);
        return false;
      case 'lead':
        a.follow = null;
        return false;
      case 'cull':
        this.kill(a, u);
        Object.assign(T, { kind: 'butcher', anim: 'gather', time: 2, near: 0.5 });
        return true;
    }
    return false;
  }

  // Une bête sauvage rejoint le troupeau d'une colonie (un louveteau devient chien).
  tame(a, c) {
    a.camp = c;
    a.herd = 0;
    a.calmBy = null;
    if (a.species === 'wolf') a.species = 'dog';
    a.refresh();
    const t = c.tamed || (c.tamed = {});
    if (!t[a.species]) { t[a.species] = this.game.clock.year; this.game.bus.emit('fauna', { kind: 'tamed', c, species: a.species }); }
  }

  // ---------------------------------------------------------------- saisons et années
  // Au printemps, les petits naissent (dans la limite de ce que le pays ou le village nourrit).
  spring() {
    if (!laws.animals) return;
    const g = this.game, A = g.animals, groups = new Map(), wild = {}, born = [];
    for (const a of A) {
      if (!a.alive) continue;
      if (!a.camp) wild[a.species] = (wild[a.species] || 0) + 1;
      if (a.age < (a.species === 'chicken' ? 0.8 : 1.5)) continue;
      const key = a.camp ? `c${a.camp.id}|${a.species}` : `h${a.herd}`;
      let e = groups.get(key);
      if (!e) groups.set(key, (e = { male: false, females: [] }));
      if (a.male) e.male = true; else e.females.push(a);
    }
    for (const e of groups.values()) {
      if (!e.male) continue;
      for (const m of e.females) {
        if (A.length + born.length >= MAX_ANIMALS) break;
        const S = m.S;
        if (m.camp) {
          const h = m.camp._herd || (m.camp._herd = {});
          let n = 0;
          for (const sp in h) n += h[sp];
          if ((h[m.species] || 0) >= this.maxOf(m.camp, m.species) || n >= this.capOf(m.camp) || Math.random() > 0.8) continue;
          h[m.species] = (h[m.species] || 0) + 1; // compté tout de suite (plusieurs mères dans le troupeau)
        } else if ((wild[m.species] || 0) >= (this.caps[m.species] || 4) * 1.2 || Math.random() > 0.7) continue;
        const k = 1 + Math.floor(Math.random() * S.litter);
        for (let i = 0; i < k; i++) {
          const p = g.world.nearestWalkable(m.x + rand(-0.6, 0.6), m.y + rand(-0.6, 0.6), 2);
          if (!p) continue;
          const b = new Animal(m.species, p.x, p.y, { age: 0, herd: m.herd, camp: m.camp, coat: Math.random() < 0.7 ? m.coat : m.coat + 1 });
          b.hx = m.hx; b.hy = m.hy;
          born.push(b);
          if (!m.camp) wild[m.species] = (wild[m.species] || 0) + 1;
        }
      }
    }
    for (const b of born) this.add(b);
    if (born.length && g.mode === 'play') g.bus.emit('fauna', { kind: 'spring', n: born.length });
  }

  // Chaque année : l'âge, la mort de vieillesse, et des bêtes qui reviennent quand on a trop chassé.
  year() {
    const g = this.game;
    for (const a of g.animals) {
      if (!a.alive) continue;
      const wasYoung = a.young;
      a.age += 1;
      if (wasYoung && !a.young) a.refresh();
      if (a.age > a.life) { a.alive = false; a.state = 'dead'; a.vx = a.vy = 0; a.deadTime = 0; a.setAnim('ko', true); }
    }
    for (const sp in this.caps) {
      const n = this.count(sp), cells = this.cells[sp];
      if (n >= Math.max(2, this.caps[sp] * 0.3) || !cells || !cells.length || Math.random() < 0.5) continue;
      // un troupeau arrive d'ailleurs, loin des villages
      for (let k = 0; k < 10; k++) {
        const i = pick(cells), x = (i % g.world.w) + 0.5, y = Math.floor(i / g.world.w) + 0.5;
        if (g.camps.some((c) => Math.hypot(c.x - x, c.y - y) < 14)) continue;
        this.spawnHerd(sp, x, y);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- sauvegarde
  encode(E) {
    const now = this.game.time;
    return {
      caps: this.caps, herdN: this.herdN,
      list: this.game.animals.filter((a) => a.alive).map((a) => {
        const r = { s: a.species, x: +a.x.toFixed(2), y: +a.y.toFixed(2), a: +a.age.toFixed(2), l: +a.life.toFixed(1), c: a.coat, sd: a.seed, hp: Math.round(a.hp) };
        if (a.male) r.m = 1;
        if (a.camp) r.camp = E.val(a.camp); else { r.h = a.herd; if (a.hx != null) { r.hx = +a.hx.toFixed(1); r.hy = +a.hy.toFixed(1); } }
        if (a.ready > now) r.rd = +(a.ready - now).toFixed(1);
        if (a.fed > now) r.fd = +(a.fed - now).toFixed(1);
        return r;
      }),
    };
  }

  decode(doc, D) {
    const g = this.game;
    if (!doc) return; // vieille sauvegarde : la faune toute neuve du monde est gardée
    g.animals = [];
    this.caps = doc.caps || {};
    this.herdN = doc.herdN || 1;
    for (const r of doc.list || []) {
      if (!SPECIES[r.s]) continue;
      const camp = r.camp ? D.val(r.camp) : null;
      const a = new Animal(r.s, r.x, r.y, { male: !!r.m, age: r.a, life: r.l, coat: r.c, seed: r.sd, camp, herd: r.h || 0 });
      a.hp = Math.min(a.maxHp, r.hp ?? a.maxHp);
      if (r.hx != null) { a.hx = r.hx; a.hy = r.hy; }
      if (r.rd) a.ready = g.time + r.rd;
      if (r.fd) a.fed = g.time + r.fd;
      this.add(a);
    }
    this.census();
  }
}
