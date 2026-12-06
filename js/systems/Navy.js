import { TILES } from '../world/tiles.js';
import { FACTIONS } from '../entities/factions.js';
import { Boat } from '../entities/Boat.js';
import { rand } from '../core/rng.js';

// La mer : îles, ports, navires.
//  - Chaque case de terre appartient à une île (world.isle), chaque case d'eau à une mer
//    (world.sea), recalculées au chargement et après chaque retouche de la carte.
//  - Work.goTo demande d'abord à la marine (steer) : si le but est sur une autre île, on
//    marche jusqu'au port d'embarquement (case de rive la plus proche de l'autre rive), on
//    monte dans un navire du royaume qui attend là (ou qu'on y arme), il part quand il est
//    plein ou quand plus personne n'arrive, traverse, débarque, puis rentre à son port.
//  - Colons, marchands et armées l'utilisent donc sans le savoir : leur but est simplement
//    de l'autre côté de l'eau. L'usage du navire (guerre, commerce, colons) dépend de ceux
//    qui sont à bord.
//  - Bataille navale : deux navires ennemis proches s'envoient flèches et boulets ; un navire
//    de guerre attaque aussi les marchands et les colons ennemis. Coulé : tous à l'eau.
// Un passager a `u.aboard` (navire) : il n'est plus simulé, ni dans la grille, ni dessiné.
export const CAP = 14;          // passagers au plus
const MAX_FLEET = 6;            // navires d'un royaume à la fois
const SPEED = 2.6;              // cases par seconde
const TRIP_TTL = 60;            // un trajet calculé sert une minute
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Navy {
  constructor(game) {
    this.game = game;
    this.boats = [];
    game.boats = this.boats;
    this.trips = new Map();
    this.coast = new Map();     // île → [{ i, w, s }] (case de rive, case d'eau voisine, mer)
    this.fightT = 0;
    this.rescueT = 0;
    this.q = null; this.prev = null; this.stamp = null; this.pass = 0;
  }

  // ---------------------------------------------------------------- îles et mers
  reset(world) {
    for (const b of this.boats) for (const u of b.passengers) u.aboard = null;
    this.boats.length = 0;
    this.scan(world);
    this.rescueAll();
  }

  // Composantes de terre (îles) et d'eau (mers), et rives de chaque île.
  scan(world = this.game.world) {
    const { w, h } = world, n = w * h;
    const isle = new Uint16Array(n), sea = new Uint16Array(n), q = new Int32Array(n);
    const liquid = (i) => !!TILES[world.tiles[i]].liquid;
    let ni = 0, ns = 0;
    for (let s = 0; s < n; s++) {
      const wet = liquid(s), arr = wet ? sea : isle;
      if (arr[s] || (!wet && !TILES[world.tiles[s]].walk)) continue;
      const id = wet ? ++ns : ++ni;
      let head = 0, tail = 0;
      q[tail++] = s; arr[s] = id;
      while (head < tail) {
        const i = q[head++], x = i % w, y = (i - x) / w;
        for (let k = 0; k < 4; k++) {
          const X = x + N8[k][0], Y = y + N8[k][1];
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X;
          if (arr[j] || liquid(j) !== wet || (!wet && !TILES[world.tiles[j]].walk)) continue;
          arr[j] = id; q[tail++] = j;
        }
      }
    }
    world.isle = isle; world.sea = sea;
    this.coast.clear();
    for (let i = 0; i < n; i++) {
      if (!isle[i]) continue;
      const x = i % w, y = (i - x) / w;
      for (let k = 0; k < 4; k++) {
        const X = x + N8[k][0], Y = y + N8[k][1];
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X;
        if (!sea[j]) continue;
        let list = this.coast.get(isle[i]);
        if (!list) this.coast.set(isle[i], (list = []));
        list.push({ i, w: j, s: sea[j] });
        break;
      }
    }
    this.trips.clear();
    this.q = q; this.prev = new Int32Array(n); this.stamp = new Uint32Array(n); this.pass = 0;
  }

  isleAt(x, y) {
    const W = this.game.world;
    if (!W.isle || x < 0 || y < 0 || x >= W.w || y >= W.h) return 0;
    return W.isle[(y | 0) * W.w + (x | 0)];
  }

  // Trajet de l'île a vers le point (x, y) de l'île b : port d'embarquement, rive d'arrivée.
  trip(a, x, y, b) {
    const W = this.game.world, key = `${a}>${(x | 0) >> 2},${(y | 0) >> 2}`, now = this.game.time;
    const old = this.trips.get(key);
    if (old !== undefined && now - old.t < TRIP_TTL) return old.v;
    const dist = (i, px, py) => { const cx = i % W.w, cy = (i - cx) / W.w; return Math.hypot(cx + 0.5 - px, cy + 0.5 - py); };
    let land = null, bd = 1e9;
    for (const c of this.coast.get(b) || []) {
      const d = dist(c.i, x, y);
      if (d < bd && W.walkGrid()[c.i]) { bd = d; land = c; }
    }
    let v = null;
    if (land) {
      const lx = (land.i % W.w) + 0.5, ly = Math.floor(land.i / W.w) + 0.5;
      let emb = null; bd = 1e9;
      for (const c of this.coast.get(a) || []) {
        if (c.s !== land.s || !W.walkGrid()[c.i]) continue;
        const d = dist(c.i, lx, ly);
        if (d < bd) { bd = d; emb = c; }
      }
      if (emb) {
        const cx = (i) => (i % W.w) + 0.5, cy = (i) => Math.floor(i / W.w) + 0.5;
        v = { key, a, b, ex: cx(emb.i), ey: cy(emb.i), ew: emb.w, wx: cx(emb.w), wy: cy(emb.w), lx, ly, lw: land.w, lwx: cx(land.w), lwy: cy(land.w) };
      }
    }
    this.trips.set(key, { t: now, v });
    return v;
  }

  // ---------------------------------------------------------------- Work.goTo
  // undefined : rien à voir avec la mer (marche ordinaire) ; sinon false (en route).
  steer(u, x, y) {
    if (u.aboard) { u.vx = u.vy = 0; return false; }
    // poursuite d'un ennemi tout proche : jamais en bateau
    const t = u.target;
    if (t && t.alive && Math.abs(t.x - x) + Math.abs(t.y - y) < 0.6) return undefined;
    const a = this.isleAt(u.x, u.y), b = this.isleAt(x, y);
    if (!a || !b || a === b) return undefined;
    // on ne prend la mer que pour un vrai voyage : guerre, chasse aux esclaves, commerce,
    // fuite ou départ au loin, ou rejoindre sa maison (colons) ; jamais pour un arbre d'en face
    const home = u.home && !u.home.dead && this.isleAt(u.home.x, u.home.y) === b;
    if (!u.raid && !u.runTo && !(u.task && u.task.trade) && !home) return undefined;
    const T = this.trip(a, x, y, b);
    if (!T) return undefined;
    if (Math.hypot(T.ex - u.x, T.ey - u.y) > 1) { this.game.work.walk(u, T.ex, T.ey, 0.8); return false; }
    this.board(u, T);
    return false;
  }

  kingdomOf(u) { return (u.home && u.home.kingdom) || (u.raid && u.raid.k) || null; }

  board(u, T) {
    const g = this.game, k = this.kingdomOf(u);
    let boat = this.boats.find((o) => o.state === 'dock' && o.kingdom === k && o.faction === (k ? o.faction : u.faction) && o.trip.key === T.key && o.passengers.length < CAP);
    if (!boat) {
      // un navire à quai, libre, dans ce même port
      boat = this.boats.find((o) => o.state === 'dock' && o.kingdom === k && !o.passengers.length && Math.hypot(o.x - T.wx, o.y - T.wy) < 3);
      if (boat) boat.trip = T;
    }
    if (!boat) {
      if (this.boats.filter((o) => o.kingdom === k).length >= MAX_FLEET) { u.vx = u.vy = 0; u.setState('idle'); return; } // il attend un navire
      const banner = k ? k.banner : FACTIONS[u.faction].banner;
      boat = new Boat(T.wx + rand(-0.2, 0.2), T.wy + rand(-0.2, 0.2), T, k, u.faction, banner);
      boat.face(T.lwx - T.wx, T.lwy - T.wy);
      this.boats.push(boat);
      g.effects.bits(boat.sx, boat.sy - 4, ['#946036', '#6e4424', '#cc9e68'], 8);
    }
    u.aboard = boat;
    u.vx = u.vy = 0;
    u.path = null; u.pathGoal = null;
    u.x = boat.x; u.y = boat.y;
    u.setState('idle');
    // le cheval de bât reste au village
    if (u.task && u.task.horse) { u.task.horse.follow = null; u.task.horse.caravan = false; u.task.horse = null; }
    boat.passengers.push(u);
    boat.wait = u.raid ? 6 : 3; // une armée arrive par petits groupes : on l'attend un peu plus
    boat.idleT = 0;
  }

  // ---------------------------------------------------------------- simulation
  update(dt) {
    const g = this.game;
    if (!g.world || !g.world.isle) return;
    for (let i = this.boats.length - 1; i >= 0; i--) {
      const b = this.boats[i];
      b.tick(dt);
      // les passagers suivent le navire (et ne vieillissent pas en route ? si : ils vivent à bord)
      for (let j = b.passengers.length - 1; j >= 0; j--) {
        const u = b.passengers[j];
        if (!u.alive || u.remove || u.aboard !== b) { b.passengers.splice(j, 1); continue; }
        u.x = b.x; u.y = b.y; u.vx = u.vy = 0;
      }
      if (b.state === 'sink') { if (b.anim === 'sink' && b.animTime * 5 >= 6) this.boats.splice(i, 1); continue; }
      if (b.state === 'dock') {
        b.setAnim('idle');
        if (b.passengers.length) {
          b.wait -= dt;
          if (b.wait <= 0 || b.passengers.length >= CAP) this.depart(b);
        } else if ((b.idleT += dt) > 90) { this.boats.splice(i, 1); g.effects.bits(b.sx, b.sy - 4, ['#946036', '#6e4424'], 6); }
        continue;
      }
      // en mer : il suit son chemin d'eau, l'écume jaillit à la proue
      b.setAnim('sail');
      if ((b.foamT = (b.foamT || 0) - dt) <= 0) { b.foamT = 0.25; g.effects.bits(b.sx, b.sy + 2, ['#cfe6f6', '#ffffff', '#8cc6ee'], 2); }
      if (this.follow(b, dt)) {
        if (b.state === 'sail') this.land(b);
        else { b.state = 'dock'; b.idleT = 0; }
      }
    }
    if ((this.fightT -= dt) <= 0) { this.fightT = 0.6; this.battles(); }
    if ((this.rescueT -= dt) <= 0) { this.rescueT = 3; this.rescueAll(); }
  }

  depart(b) {
    const P = b.passengers;
    const war = P.filter((u) => u.raid && u.role === 'soldier').length, merch = P.some((u) => u.job === 'merchant');
    b.setKind(war ? 'war' : merch ? 'trade' : P.some((u) => u.role === 'soldier') && P.every((u) => u.role === 'soldier') ? 'war' : 'colony');
    b.path = this.waterPath(b.x, b.y, b.trip.lw);
    if (!b.path) { // plus de chemin (carte retouchée) : tout le monde redescend
      for (const u of P) this.drop(u, b.trip.ex, b.trip.ey);
      P.length = 0;
      return;
    }
    b.state = 'sail';
  }

  follow(b, dt) {
    let step = SPEED * dt;
    while (step > 0 && b.path.length) {
      const p = b.path[0], dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy);
      if (d <= step) { b.x = p.x; b.y = p.y; b.path.shift(); step -= d; continue; }
      b.x += (dx / d) * step; b.y += (dy / d) * step;
      b.face(dx, dy);
      step = 0;
    }
    return !b.path.length;
  }

  // Arrivée : tout le monde débarque sur la rive, puis le navire rentre au port.
  land(b) {
    const g = this.game, T = b.trip, P = b.passengers;
    for (const u of P) this.drop(u, T.lx, T.ly);
    if (P.length) {
      const lead = P.find((u) => u.raid) || P[0];
      if (b.kind === 'war' && lead.raid && lead.raid.target) g.bus.emit('war', { kind: 'landing', u: lead, n: P.length, target: lead.raid.target });
      else if (b.kind === 'colony' && lead.home && !lead.home._landed) { lead.home._landed = true; g.bus.emit('realm', { kind: 'overseas', u: lead, c: lead.home, k: lead.home.kingdom }); }
      g.effects.dust(b.sx, b.sy, 8);
    }
    P.length = 0;
    b.state = 'back';
    b.path = this.waterPath(b.x, b.y, T.ew) || [];
  }

  drop(u, x, y) {
    const p = this.game.world.nearestWalkable(x + rand(-0.6, 0.6), y + rand(-0.6, 0.6), 3) || this.game.world.nearestWalkable(x, y, 8);
    u.aboard = null;
    if (p) { u.x = p.x; u.y = p.y; }
    u.path = null; u.pathGoal = null; u.pathT = -99; u.progT = null;
  }

  // Les êtres restés dans l'eau (chargement d'une partie, carte retouchée) regagnent la terre.
  rescueAll() {
    const g = this.game, W = g.world;
    if (!W) return;
    const back = (o) => {
      if (!o.alive || o.aboard) return;
      const i = (o.y | 0) * W.w + (o.x | 0);
      if (i < 0 || i >= W.tiles.length || !TILES[W.tiles[i]].liquid) return;
      const p = W.nearestWalkable(o.x, o.y, 6) || W.nearestWalkable(o.x, o.y, 20);
      if (p) { o.x = p.x; o.y = p.y; o.path = null; }
    };
    for (const u of g.units) back(u);
    for (const a of g.animals) back(a);
  }

  // Chemin d'eau (largeur d'abord, 8 directions sans couper les rives), puis lissé en lignes
  // droites ; null si la case d'arrivée n'est pas dans la même mer.
  waterPath(x0, y0, goal) {
    const W = this.game.world, w = W.w, start = (y0 | 0) * w + (x0 | 0);
    const wet = (i) => !!TILES[W.tiles[i]].liquid;
    if (!wet(start) || !wet(goal) || W.sea[start] !== W.sea[goal]) return null;
    const q = this.q, prev = this.prev, st = this.stamp, pass = ++this.pass;
    let head = 0, tail = 0, found = start === goal;
    q[tail++] = start; st[start] = pass; prev[start] = -1;
    while (head < tail && !found) {
      const i = q[head++], x = i % w, y = (i - x) / w;
      for (const [dx, dy] of N8) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= W.h) continue;
        const j = Y * w + X;
        if (st[j] === pass || !wet(j)) continue;
        if (dx && dy && (!wet(y * w + X) || !wet(Y * w + x))) continue;
        st[j] = pass; prev[j] = i; q[tail++] = j;
        if (j === goal) { found = true; break; }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let i = goal; i !== -1; i = prev[i]) cells.push({ x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 });
    cells.reverse();
    // lissage : on saute les cases tant que la ligne droite reste sur l'eau
    const clear = (a, c) => {
      const n = Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) * 3);
      for (let k = 1; k < n; k++) {
        const px = a.x + ((c.x - a.x) * k) / n, py = a.y + ((c.y - a.y) * k) / n;
        if (!wet((py | 0) * w + (px | 0))) return false;
      }
      return true;
    };
    const out = [];
    let a = { x: x0, y: y0 }, k = 0;
    while (k < cells.length) {
      let far = k;
      while (far + 1 < cells.length && clear(a, cells[far + 1])) far++;
      out.push(cells[far]);
      a = cells[far];
      k = far + 1;
    }
    return out;
  }

  // ---------------------------------------------------------------- batailles navales
  crew(b) { return b.passengers.filter((u) => u.alive && u.role === 'soldier'); }

  hostileBoats(a, b) {
    if (a.kingdom && a.kingdom === b.kingdom) return false;
    const pa = a.passengers[0], pb = b.passengers[0];
    if (!pa || !pb) return false;
    return this.game.diplomacy.hostile(pa, pb);
  }

  battles() {
    const g = this.game, fx = g.effects, B = this.boats;
    for (const a of B) {
      if (a.state !== 'sail' && a.state !== 'back') continue;
      const crew = this.crew(a);
      if (!crew.length) continue;
      let t = null, bd = 3.2;
      for (const o of B) {
        if (o === a || o.state === 'sink' || !o.passengers.length) continue;
        const d = Math.hypot(o.x - a.x, o.y - a.y);
        if (d < bd && this.hostileBoats(a, o)) { bd = d; t = o; }
      }
      if (!t) continue;
      // salve : chaque guerrier à bord tire (arc, fusil, javelot…)
      const dmg = Math.round(crew.reduce((s, u) => s + 2 + u.level, 0) * (a.kingdom ? a.kingdom.bonus.atk || 1 : 1));
      t.hp -= dmg;
      t.flash = 0.15;
      fx.smoke(a.sx, a.sy - 14);
      fx.sparks(t.sx, t.sy - 10, 6);
      fx.bits(t.sx, t.sy - 6, ['#946036', '#6e4424', '#cc9e68'], 4);
      fx.text(t.sx, t.sy - 30, `-${dmg}`, '#ffb347');
      if (!a._fought || a._fought !== t) { a._fought = t; t._fought = t._fought || a; if (!a._told) { a._told = true; g.bus.emit('war', { kind: 'sea_battle', a: a.kingdom, b: t.kingdom }); } }
      if (t.hp <= 0) this.sink(t, crew[0]);
    }
  }

  sink(b, by) {
    const g = this.game;
    const n = b.passengers.length;
    for (const u of b.passengers) {
      u.aboard = null;
      if (!u.alive) continue;
      g.combat.kill(u, by, { noKO: true });
      u.remove = true; // noyé : pas de corps sur l'eau
    }
    b.passengers.length = 0;
    b.state = 'sink';
    b.setAnim('sink', true);
    g.effects.ring(b.sx, b.sy, 30, '#8cc6ee', 0.8);
    g.effects.smoke(b.sx, b.sy - 10);
    g.bus.emit('war', { kind: 'sunk', k: by && this.kingdomOf(by), lost: b.kingdom, n, what: b.name });
  }
}
