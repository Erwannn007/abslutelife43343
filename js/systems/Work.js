import { OBJECTS, OBJ, HARVEST } from '../world/objects.js';
import { driveOf } from '../entities/drives.js';
import { TILES } from '../world/tiles.js';
import { JOBS } from '../entities/jobs.js';
import { rand, pick } from '../core/rng.js';
import { SEASONS, WINTER } from './Time.js';
import { laws } from '../core/laws.js';

// Le travail des villageois et le cycle de la nature.
//  bûcheron → arbres (bois) ; mineur → rochers et filons (pierre, fer, or) ;
//  cueilleur → baies ; paysan → sème, fait pousser et récolte le blé ;
//  pêcheur → bord de l'eau ; bâtisseur → élève maisons et grande salle (systems/Kingdoms.js).
// Chacun va au travail, travaille (animation de son métier), rapporte sa récolte au
// campement, puis recommence. La nuit, tout le monde se rassemble autour du feu.
const WORK_TIME = { chop: 3.2, mine: 3.6, gather: 2.4, hoe: 3, fish: 7, hammer: 3.4 };
const SEARCH = 16;          // rayon de recherche autour du campement (cases)
const SEARCH_FAR = 28;      // ... et plus loin quand il n'y a rien autour
const GROW = {              // durées de pousse (secondes de jeu)
  stump: [60, 120], sapling: [90, 150], bush: [70, 110], wheat1: [22, 30], wheat2: [22, 30],
};
const BITS = {
  wood: ['#86593a', '#a87a52', '#4a923d', '#7dc257'], stone: ['#838894', '#b1b6bf', '#5a5f6b'],
  iron: ['#a55a2e', '#838894'], gold: ['#e0b23a', '#ffe07a', '#838894'], food: ['#d02c36', '#4a923d', '#ffe07a'],
};

export class WorkSystem {
  constructor(game) {
    this.game = game;
    this.growing = new Map(); // case -> { at: temps de jeu où elle change }
    this.unreachable = new Map(); // case -> temps de jeu jusqu'auquel on ne la vise plus
  }

  clear() { this.growing.clear(); this.unreachable.clear(); }

  // ---------------------------------------------------------------- nature
  // durée de pousse selon la saison (plus vite au printemps, plus lent à l'automne)
  grow(i, kind) {
    // le blé pousse plus vite chez un royaume qui connaît l'agriculture
    const [a, b] = GROW[kind], k = (SEASONS[this.game.clock.season].grow || 1) * (kind.startsWith('wheat') ? this.game.tech.bonusAt(i).grow : 1);
    this.growing.set(i, this.game.time + rand(a, b) * k / laws.nature);
  }

  updateNature(dt) {
    const g = this.game, w = g.world;
    // l'hiver, la nature dort : rien ne pousse, les échéances reculent d'autant
    if (g.clock.season === WINTER) { for (const [i, at] of this.growing) this.growing.set(i, at + dt); return; }
    for (const [i, at] of this.growing) {
      if (g.time < at) continue;
      this.growing.delete(i);
      const tx = i % w.w, ty = Math.floor(i / w.w), o = OBJECTS[w.objs[i]];
      if (!o) continue;
      if (o.key === 'stump') { w.setObj(tx, ty, OBJ.sapling); this.grow(i, 'sapling'); }
      else if (o.key === 'sapling') w.setObj(tx, ty, w.level(tx, ty) >= 3 || Math.random() < 0.3 ? OBJ.pine : OBJ.oak);
      else if (o.key === 'bush') w.setObj(tx, ty, OBJ.berries);
      else if (o.key === 'wheat1') { w.setObj(tx, ty, OBJ.wheat2); this.grow(i, 'wheat2'); }
      else if (o.key === 'wheat2') w.setObj(tx, ty, OBJ.wheat3);
    }
  }

  // ---------------------------------------------------------------- villageois
  think(u, dt) {
    const g = this.game;
    if (!u.home || u.home.dead) g.assignHome(u); // (jamais camps.includes : coût habitants × villages)
    if (!u.home) { g.ai.wander(u, dt); return; }
    // un marchand en voyage continue sa route, même la nuit
    if (u.task && u.task.trade && u.ageGroup === 'adult') { this.doTask(u, dt); return; }
    const night = g.clock.isNight;
    // enfants et anciens : ils restent près du feu (les enfants jouent)
    if (u.ageGroup !== 'adult' || night) {
      if (u.task) this.release(u);
      if (u.load && u.ageGroup === 'adult') { this.deposit(u, dt); return; }
      this.stayHome(u, dt, night);
      return;
    }
    if (u.load) { this.deposit(u, dt); return; }
    if (!u.task) {
      u.taskWait = (u.taskWait || 0) - dt;
      if (u.taskWait > 0) { this.stayHome(u, dt); return; }
      u.task = this.findTask(u);
      if (!u.task) { u.taskWait = rand(2, 4); this.stayHome(u, dt); return; }
    }
    this.doTask(u, dt);
  }

  release(u) {
    if (u.task && u.task.idx != null) this.game.world.reserved.delete(u.task.idx);
    u.task = null;
    if (u.state === 'work') { u.state = 'idle'; u.setAnim('idle'); }
  }

  // Avance vers un point ; true quand il y est. Un but sur une autre île : la marine s'en
  // charge (port, navire, traversée), voir systems/Navy.js.
  goTo(u, x, y, near = 0.3) {
    const nav = this.game.navy.steer(u, x, y);
    return nav === undefined ? this.walk(u, x, y, near) : nav;
  }

  // Marche à pied vers un point (chemin A*) ; true quand il y est.
  walk(u, x, y, near = 0.3) {
    const d0 = Math.hypot(x - u.x, y - u.y);
    if (d0 <= near) { u.vx = u.vy = 0; u.pathGoal = null; u.stuckT = 0; return true; }
    // il n'avance plus (coincé contre un obstacle, à frotter de gauche à droite) : tout près du
    // but, on considère qu'il y est ; plus loin, on recalcule le chemin
    const now0 = this.game.time;
    if (u.progT == null || d0 < u.progD - 0.15) { u.progD = d0; u.progT = now0; }
    else if (now0 - u.progT > 1.2) {
      u.progD = d0; u.progT = now0;
      if (d0 < 1.6) { u.vx = u.vy = 0; u.pathGoal = null; return true; }
      u.pathT = -99;
    }
    // chemin de case en case (contourne maisons, remparts, eau), recalculé si le but a bougé
    // de plus d'une case ou toutes les 4 secondes ; à défaut, tout droit. Un budget de calculs
    // par pas de simulation évite les à-coups quand toute une armée cherche son chemin.
    const g = this.game, now = g.time;
    const moved = u.pathGoal == null || Math.abs(x - u.pathGX) + Math.abs(y - u.pathGY) > (d0 > 6 ? 1.5 : 0.75);
    if (d0 <= 1.2) { u.path = []; u.pathGoal = 1; u.pathGX = x; u.pathGY = y; u.pathT = now; u.noPath = false; }
    else if (moved && g.pathBudget <= 0) { u.pathGoal = null; if (!u.path || !u.path.length) u.path = []; } // l'ancien chemin (ou tout droit) en attendant son tour
    else if ((moved || now - u.pathT > 4) && g.pathBudget > 0) {
      g.pathBudget--;
      const p = g.world.findPath(u.x, u.y, x, y, u.task && u.task.trade ? 6000 : 1500, true);
      u.noPath = !p && d0 > 2.5; // but inaccessible (rocher sur une île, arbre emmuré…)
      u.path = p || [];
      u.pathGoal = 1;
      u.pathGX = x; u.pathGY = y;
      u.pathT = now;
    }
    if (!u.path) u.path = [];
    let tx = x, ty = y;
    while (u.path.length) {
      const p = u.path[0];
      if (u.path.length > 1 && Math.hypot(p.x - u.x, p.y - u.y) < 0.4) { u.path.shift(); continue; }
      if (u.path.length === 1) {
        // chemin partiel (but trop loin pour un seul calcul) : arrivé au bout, on recalcule
        if (u.path.partial) {
          if (Math.hypot(p.x - u.x, p.y - u.y) < 0.4) { u.path.length = 0; u.pathT = -99; break; }
          tx = p.x; ty = p.y; break;
        }
        u.path.length = 0; break; // dernière case : on vise le point exact
      }
      tx = p.x; ty = p.y;
      break;
    }
    const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy) || 1;
    const sp = u.stats.speed * (u.load ? 0.8 : 1);
    u.vx = (dx / d) * sp;
    u.vy = (dy / d) * sp;
    u.face(dx, dy);
    u.setState('walk');
    return false;
  }

  stayHome(u, dt, night = false) {
    const c = u.home;
    const d = Math.hypot(u.x - c.x, u.y - c.y);
    // trop loin du feu : il revient (seuil plus large que la balade, sinon il oscille à la limite)
    if (d > (night ? 3.2 : 4.2) && !u.backHome) u.backHome = { x: c.x + rand(-1.2, 1.2), y: c.y + rand(-1.2, 1.2) };
    if (u.backHome) {
      if (!this.goTo(u, u.backHome.x, u.backHome.y, 0.8)) return;
      u.backHome = null;
    }
    if (u.ageGroup === 'child' && !night && Math.random() < dt * 0.4) { u.state = 'idle'; u.setAnim('play', true); u.vx = u.vy = 0; return; }
    if (u.anim === 'play' && u.animTime < 2.5) return;
    // flâne doucement autour du feu
    u.wanderT = (u.wanderT || 0) - dt;
    if (u.wanderT <= 0) {
      // la nuit, les époux dorment côte à côte et les petits restent contre leur mère
      const near = night ? (u.ageGroup === 'child' ? u.parents[0] : u.spouse) : null;
      const at = near && near.alive && near.home === c && Math.hypot(near.x - c.x, near.y - c.y) < 3 ? near : null;
      const r = at ? 0.7 : night ? 1.8 : 2.6, a = rand(0, Math.PI * 2), k = rand(at ? 0.3 : 0.8, r), o = at || c;
      u.wx = o.x + Math.cos(a) * k; u.wy = o.y + Math.sin(a) * k; u.wanderT = rand(2, 5);
      if (!this.game.world.walkable(u.wx, u.wy)) u.wx = null;
    }
    if (u.wx != null && !this.goTo(u, u.wx, u.wy, 0.3)) { u.vx *= 0.45; u.vy *= 0.45; return; }
    u.wx = null;
    u.vx = u.vy = 0;
    if (u.state !== 'idle') u.setState('idle');
    if (night) u.face(c.x - u.x, c.y - u.y);
  }

  deposit(u, dt) {
    const c = u.home, p = c.dropPoint(this.game.world, u);
    // au bord du feu, ça suffit : on pose sa charge
    if (Math.hypot(u.x - c.x, u.y - c.y) > 1.5 && !this.goTo(u, p.x, p.y, 0.7)) return;
    if (u.load === 'goods') { this.game.trade.unload(u, c); u.state = 'idle'; u.setAnim('idle'); return; } // marchandises d'un voyage interrompu
    c.deposit(this.game.world, u.load, u.loadN || 1);
    u.deeds.work = (u.deeds.work || 0) + 1; // l'ouvrage d'une vie (ambition : maître de son métier)
    this.game.effects.bits(u.sx, u.sy - 6, BITS[u.load] || BITS.food, 5);
    u.setLoad(null);
    u.loadN = 0;
    u.state = 'idle';
    u.setAnim('idle');
  }

  // ---- trouver du travail
  findTask(u) {
    const job = u.job, c = u.home, w = this.game.world;
    // un rite au village (prière, offrande, fête : systems/Faith.js) : le prêtre y va toujours
    const r = c.rite;
    if (r && r.left > 0 && this.game.time < r.until && job !== 'merchant' && (u.priest || Math.random() < 0.55)) {
      const t = this.game.faith.riteTask(u, r);
      if (t) return t;
    }
    if (job === 'builder') {
      // un chantier ? on s'y met, à côté des poteaux ; sinon on rafistole le campement
      if (c.site) {
        const s = c.site, spots = [[0.95, 0.2], [0.2, 0.95], [-0.95, 0.2], [0.2, -0.95], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [1.3, 0], [0, 1.3], [-1.3, 0], [0, -1.3]];
        const ok = spots.map(([dx, dy]) => ({ x: s.tx + 0.5 + dx, y: s.ty + 0.5 + dy })).filter((p) => w.walkable(p.x, p.y));
        // le côté le plus proche (passer derrière le chantier le bloquerait contre ses poteaux)
        ok.sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y));
        const p = ok[Math.random() < 0.7 ? 0 : Math.min(1, ok.length - 1)];
        if (p) return { kind: 'build', site: true, tx: s.tx, ty: s.ty, x: p.x, y: p.y, anim: 'hammer', near: 0.55 };
      }
      // pas de chantier : il va chercher le bois de la prochaine maison (sinon les petites
      // colonies restaient sans bois, plafonnées, avec un bâtisseur les bras croisés)
      if ((c.stock.wood || 0) < 24) {
        const t = this.nearestObj(c.tx, c.ty, HARVEST.lumberjack, SEARCH) || this.nearestObj(c.tx, c.ty, HARVEST.lumberjack, SEARCH_FAR, null, SEARCH);
        if (t) return this.harvestTask(u, t, 'chop');
      }
      return { kind: 'build', x: c.x + rand(-1.6, 1.6), y: c.y + rand(-1.6, 1.6), anim: 'hammer' };
    }
    // chasseur et berger : leurs tâches suivent des bêtes qui bougent (systems/Fauna.js)
    if (job === 'hunter') return this.game.fauna.hunterTask(u);
    if (job === 'herder') return this.game.fauna.herderTask(u);
    if (job === 'merchant') return this.game.trade.merchantTask(u);
    if (job === 'fisher') {
      const spot = this.shoreNear(c);
      return spot ? { kind: 'fish', x: spot.x, y: spot.y, face: spot.face, anim: 'fish' } : null;
    }
    if (job === 'farmer') {
      const ripe = this.nearestObj(c.tx, c.ty, ['wheat3'], 4);
      if (ripe) return this.harvestTask(u, ripe, 'hoe');
      if (this.game.clock.season === WINTER) return null; // on ne sème pas dans la neige
      const fields = this.countObj(c.tx, c.ty, ['wheat1', 'wheat2', 'wheat3'], 4);
      if (fields < 6 + Math.floor(c.population / 2)) {
        const spot = this.freeField(c);
        if (spot) return { kind: 'plant', idx: spot.i, tx: spot.tx, ty: spot.ty, x: spot.tx + 0.5, y: spot.ty + 0.85, anim: 'hoe' };
      }
      return null;
    }
    const keys = HARVEST[job];
    if (!keys) return null;
    const pref = job === 'miner' && Math.random() < 0.4 ? ['iron', 'gold'] : null;
    // rien autour du village : on va plus loin (steppe, côte, forêt toute coupée)
    const t = this.nearestObj(c.tx, c.ty, keys, SEARCH, pref) || this.nearestObj(c.tx, c.ty, keys, SEARCH_FAR, pref, SEARCH);
    return t ? this.harvestTask(u, t, JOBS[job].anim) : null;
  }

  harvestTask(u, t, anim) {
    const w = this.game.world, o = OBJECTS[w.objs[t.i]];
    let x = t.tx + 0.5, y = t.ty + 0.5;
    if (o.solid) {
      // on se place à côté de l'arbre ou du rocher, du côté praticable le plus proche
      let best = null;
      for (const [dx, dy] of [[0.85, 0], [-0.85, 0], [0, 0.85], [0, -0.85], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
        const px = x + dx, py = y + dy;
        if (!w.walkable(px, py)) continue;
        const d = Math.hypot(px - u.x, py - u.y);
        if (!best || d < best.d) best = { x: px, y: py, d };
      }
      if (!best) return null;
      x = best.x; y = best.y;
    } else y += 0.35;
    w.reserved.set(t.i, u.id);
    return { kind: 'harvest', idx: t.i, tx: t.tx, ty: t.ty, x, y, anim };
  }

  doTask(u, dt) {
    const T = u.task, g = this.game, w = g.world;
    if (u.state !== 'work') {
      if (T.fauna && !g.fauna.track(u, T)) { this.release(u); return; }
      // au chantier, coincé contre un poteau mais à portée de marteau : ça suffit
      const atSite = T.site && (T.walk || 0) > 5 && Math.hypot(u.x - T.tx - 0.5, u.y - T.ty - 0.5) < 1.9;
      if (!atSite && !this.goTo(u, T.x, T.y, T.near || 0.25)) {
        T.walk = (T.walk || 0) + dt;
        // chemin introuvable ou trop long : il abandonne, et personne ne vise plus cette case un moment
        if (u.noPath || T.walk > (T.trade ? 150 : 25)) {
          if (T.trade) g.trade.abort(u, T);
          if (T.idx != null) this.unreachable.set(T.idx, g.time + 90);
          u.noPath = false;
          this.release(u);
        }
        return;
      }
      u.state = 'work';
      u.setAnim(T.anim, true);
      T.work = 0;
    }
    u.vx = u.vy = 0;
    if (T.tx != null) u.face(T.tx + 0.5 - u.x, T.ty + 0.5 - u.y);
    else if (T.face) u.face(T.face[0], T.face[1]);
    else if (T.animal) u.face(T.animal.x - u.x, T.animal.y - u.y);
    // un dieu qui aime le travail (et un peuple qui se croit béni) : on travaille avec ardeur
    const K = u.home && u.home.kingdom;
    T.work += dt * (K && K.faith && K.faith.workK && T.kind !== 'rite' ? K.faith.workK : 1) * (T.kind === 'rite' ? 1 : laws.work);
    // les chevaux du village tirent la charrue : le paysan va plus vite
    if (T.work < (T.time ?? WORK_TIME[T.anim] * (T.anim === 'mine' && u.type.mine ? u.type.mine : 1) * (T.anim === 'hoe' && u.home && u.home._horses ? 0.6 : 1) * (T.kind === 'build' && u.home ? (u.home.kingdom ? u.home.kingdom.bonus.build : 1) / driveOf(u.home.type).build : 1))) return;

    // un cycle de travail terminé
    const sx = u.sx, sy = u.sy;
    if (T.kind === 'harvest') {
      const o = OBJECTS[w.objs[T.idx]];
      if (!o || !Object.keys(o.res).length) { this.release(u); return; }
      const res = Object.keys(o.res)[0], n = Math.min(2, w.objHp[T.idx]);
      w.objHp[T.idx] -= n;
      g.effects.bits((T.tx - T.ty) * 16, (T.tx + T.ty + 1) * 8 - w.level(T.tx, T.ty) * 8 - 10, BITS[res], 8);
      if (w.objHp[T.idx] <= 0) this.deplete(T.tx, T.ty, o);
      this.release(u);
      u.loadN = res === 'food' ? n * 2 : n; // un panier de baies ou une gerbe nourrit plusieurs bouches
      u.setLoad(res);
    } else if (T.kind === 'plant') {
      if (!w.obj(T.tx, T.ty)) { w.setObj(T.tx, T.ty, OBJ.wheat1); this.grow(T.idx, 'wheat1'); }
      g.effects.bits(sx, sy, ['#664330', '#7d5638', '#5fa843'], 6);
      this.release(u);
    } else if (T.kind === 'fish') {
      if (Math.random() < 0.65) { u.loadN = 3; this.release(u); u.setLoad('food'); g.effects.bits(sx, sy - 10, ['#8cc6ee', '#ffffff', '#b8c4d0'], 6); }
      else this.release(u);
    } else if (T.kind === 'rite') {
      // prière, offrande, sacrifice : fini
      this.release(u);
      g.faith.riteDone(u, T);
    } else if (T.trade) {
      // arrivé au marché d'en face (on vend, on rachète) ou de retour au village
      if (g.trade.finish(u, T)) { u.state = 'idle'; u.setAnim(u.load ? 'carry' : 'idle'); T.work = 0; T.walk = 0; }
      else this.release(u);
    } else if (T.fauna) {
      // épieu lancé, bête ramenée au village : la tâche continue ; sinon elle est finie
      if (g.fauna.finish(u, T)) { u.state = 'idle'; u.setAnim('idle'); T.work = 0; T.walk = 0; }
      else this.release(u);
    } else if (T.kind === 'build') {
      u.home.built++;
      const s = u.home.site;
      if (T.site && s && s.tx === T.tx && s.ty === T.ty) g.kingdoms.progress(u.home);
      g.effects.bits(sx, sy - 6, ['#a87a52', '#ffe07a'], 4);
      this.release(u);
    }
  }

  // Ressource épuisée : l'arbre devient souche (qui repoussera), le buisson perd ses baies…
  deplete(tx, ty, o) {
    const w = this.game.world, i = w.idx(tx, ty), sx = (tx - ty) * 16, sy = (tx + ty + 1) * 8 - w.level(tx, ty) * 8;
    if (o.key === 'oak' || o.key === 'pine') {
      w.setObj(tx, ty, OBJ.stump);
      this.grow(i, 'stump');
      this.game.effects.bits(sx, sy - 30, ['#2d6a33', '#4a923d', '#7dc257', '#86593a'], 22);
      this.game.effects.dust(sx, sy, 10);
    } else if (o.key === 'berries') { w.setObj(tx, ty, OBJ.bush); this.grow(i, 'bush'); }
    else if (o.key === 'wheat3') { w.setObj(tx, ty, OBJ.wheat1); this.grow(i, 'wheat1'); }
    else { w.setObj(tx, ty, 0); this.game.effects.dust(sx, sy, 10); }
  }

  // ---- recherches autour du campement
  nearestObj(cx, cy, keys, R, prefer = null, from = 1) {
    const w = this.game.world, ids = new Set(keys.map((k) => OBJ[k])), pref = prefer ? new Set(prefer.map((k) => OBJ[k])) : null;
    let fallback = null;
    for (let r = from; r <= R; r++) {
      for (let dy = -r; dy <= r; dy++) {
        // le tour du carré seulement (les rangées du milieu : deux cases)
        const edge = dy === -r || dy === r;
        for (let dx = -r; dx <= r; dx += edge ? 1 : 2 * r) {
          const tx = cx + dx, ty = cy + dy;
          if (tx < 0 || ty < 0 || tx >= w.w || ty >= w.h) continue;
          const i = ty * w.w + tx;
          if (!ids.has(w.objs[i]) || w.reserved.has(i)) continue;
          if (this.unreachable.has(i) && this.unreachable.get(i) > this.game.time) continue;
          if (pref && !pref.has(w.objs[i])) { if (!fallback) fallback = { i, tx, ty }; continue; }
          return { i, tx, ty };
        }
      }
    }
    return fallback;
  }

  countObj(cx, cy, keys, R) {
    const w = this.game.world, ids = new Set(keys.map((k) => OBJ[k]));
    let n = 0;
    for (let ty = Math.max(0, cy - R); ty <= Math.min(w.h - 1, cy + R); ty++) {
      for (let tx = Math.max(0, cx - R); tx <= Math.min(w.w - 1, cx + R); tx++) if (ids.has(w.objs[ty * w.w + tx])) n++;
    }
    return n;
  }

  freeField(c) {
    const w = this.game.world;
    for (let r = 2; r <= 4; r++) {
      const cands = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tx = c.tx + dx, ty = c.ty + dy;
        if (tx < 1 || ty < 1 || tx >= w.w - 1 || ty >= w.h - 1) continue;
        const i = ty * w.w + tx, t = TILES[w.tiles[i]];
        if (!t.grassy || w.objs[i] || w.reserved.has(i)) continue;
        cands.push({ i, tx, ty });
      }
      if (cands.length) return pick(cands);
    }
    return null;
  }

  // Un bout de rive praticable près du campement (pour pêcher), mis en cache.
  shoreNear(c) {
    const w = this.game.world;
    if (!c.shores) {
      c.shores = [];
      for (let ty = Math.max(1, c.ty - 12); ty <= Math.min(w.h - 2, c.ty + 12); ty++) {
        for (let tx = Math.max(1, c.tx - 12); tx <= Math.min(w.w - 2, c.tx + 12); tx++) {
          if (!w.walkable(tx + 0.5, ty + 0.5)) continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (TILES[w.tile(tx + dx, ty + dy)].liquid) { c.shores.push({ x: tx + 0.5 + dx * 0.3, y: ty + 0.5 + dy * 0.3, face: [dx, dy], d: Math.hypot(tx - c.tx, ty - c.ty) }); break; }
          }
        }
      }
      c.shores.sort((a, b) => a.d - b.d);
    }
    return c.shores.length ? c.shores[Math.floor(Math.random() * Math.min(8, c.shores.length))] : null;
  }

  update(dt) {
    this.tick = (this.tick || 0) + dt;
    if (this.tick > 1) { this.updateNature(this.tick); this.tick = 0; }
  }
}
