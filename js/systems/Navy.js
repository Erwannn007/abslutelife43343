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
const PORT_DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // jetée du port vers +x, -x, +y, -y
const GUN_RANGE = 5.5;          // portée des canons d'un navire
const PORT_RANGE = 6.5;         // portée de la batterie d'un port
const BALL_SPEED = 7;           // cases par seconde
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
    this.guns = new Map();      // port "tx,ty" → recharge de sa batterie
    this.qa = [];
  }

  // ---------------------------------------------------------------- îles et mers
  reset(world) {
    for (const b of this.boats) for (const u of b.passengers) u.aboard = null;
    this.boats.length = 0;
    this.scan(world);
    this.rescueAll();
    if (this.game.kingdoms) this.dockFleet();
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
    const size = new Uint32Array(ns + 1);
    for (let i = 0; i < n; i++) if (sea[i]) size[sea[i]]++;
    this.seaSize = size;
    this.coast.clear();
    this.isleSeas = new Map(); // île → Set des mers qui la baignent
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
        let ss = this.isleSeas.get(isle[i]);
        if (!ss) this.isleSeas.set(isle[i], (ss = new Set()));
        ss.add(sea[j]);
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
  // Avec un port (P), on embarque au bout de sa jetée et l'on rentre y mouiller.
  trip(a, x, y, b, P = null) {
    const W = this.game.world, key = `${P ? `p${P.tx},${P.ty}` : a}>${(x | 0) >> 2},${(y | 0) >> 2}`, now = this.game.time;
    const old = this.trips.get(key);
    if (old !== undefined && now - old.t < TRIP_TTL) return old.v;
    const dist = (i, px, py) => { const cx = i % W.w, cy = (i - cx) / W.w; return Math.hypot(cx + 0.5 - px, cy + 0.5 - py); };
    let land = null, bd = 1e9;
    for (const c of this.coast.get(b) || []) {
      const d = dist(c.i, x, y);
      if (d < bd && W.walkGrid()[c.i]) { bd = d; land = c; }
    }
    let v = null;
    if (land && P) {
      // case de rive dans la même mer que le port
      land = null; bd = 1e9;
      for (const c of this.coast.get(b) || []) {
        if (c.s !== P.sea || !W.walkGrid()[c.i]) continue;
        const d = dist(c.i, x, y);
        if (d < bd) { bd = d; land = c; }
      }
      if (land) {
        const cx = (i) => (i % W.w) + 0.5, cy = (i) => Math.floor(i / W.w) + 0.5;
        v = { key, a, b, port: P, ex: P.ex, ey: P.ey, ew: P.w, wx: P.bx, wy: P.by, lx: cx(land.i), ly: cy(land.i), lw: land.w, lwx: cx(land.w), lwy: cy(land.w) };
      }
    } else if (land) {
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
    if (!u.raid && !u.runTo && !u.mission && !(u.task && u.task.trade) && !home) return undefined;
    // un royaume prend la mer depuis ses ports ; sans port, seuls les fuyards et les colons
    // qui rentrent chez eux bricolent une embarcation sur la rive
    const P = this.portFor(this.kingdomOf(u), a, x, y, u);
    if (!P && !u.runTo && !home) return undefined;
    const T = this.trip(a, x, y, b, P);
    if (!T) return undefined;
    if (Math.hypot(T.ex - u.x, T.ey - u.y) > (P ? 1.2 : 1)) { this.game.work.walk(u, T.ex, T.ey, 0.8); return false; }
    this.board(u, T);
    return false;
  }

  kingdomOf(u) { return (u.raid && u.raid.k) || (u.mission && u.mission.k) || (u.home && u.home.kingdom) || null; }

  // ---------------------------------------------------------------- ports
  // Ports d'un royaume (gardés 2 s) : { c, tx, ty, o, isle, sea, w (case d'eau), bx, by
  // (mouillage au bout de la jetée), ex, ey (embarquement, sur la terre derrière) }.
  portsOf(k) {
    if (!k) return [];
    const now = this.game.time;
    if (k._ports && now - k._ports.t < 2) return k._ports.list;
    const W = this.game.world, list = [];
    for (const c of k.settlements) {
      if (c.dead) continue;
      for (const b of c.buildings) {
        if (b.kind !== 'port') continue;
        const P = this.portInfo(b.tx, b.ty, b.o, c);
        if (P) list.push(P);
      }
    }
    k._ports = { t: now, list };
    return list;
  }

  portInfo(tx, ty, o, c = null) {
    const W = this.game.world;
    if (!W.sea) return null;
    const [dx, dy] = PORT_DIR[o | 0];
    const wx = tx + dx, wy = ty + dy;
    if (wx < 0 || wy < 0 || wx >= W.w || wy >= W.h) return null;
    const w = W.idx(wx, wy), sea = W.sea[w];
    if (!sea) return null; // la mer a été comblée
    // mouillage au bout de la jetée (encore dans l'eau), embarquement sur la case derrière
    const fx = wx + 0.5 + dx * 0.45, fy = wy + 0.5 + dy * 0.45;
    const deep = TILES[W.tiles[W.idx(fx | 0, fy | 0)]].liquid;
    const ex = tx + 0.5 - dx, ey = ty + 0.5 - dy;
    return { c, tx, ty, o, isle: this.isleAt(ex, ey), sea, w, bx: deep ? fx : wx + 0.5, by: deep ? fy : wy + 0.5, ex, ey };
  }

  // Un port de k sur l'île a d'où l'on peut atteindre (x, y) : le plus proche de u.
  portFor(k, a, x, y, u = null) {
    const b = this.isleAt(x, y), seas = this.isleSeas && this.isleSeas.get(b);
    if (!seas) return null;
    let best = null, bd = 1e9;
    for (const P of this.portsOf(k)) {
      if (P.isle !== a || !seas.has(P.sea)) continue;
      const d = u ? Math.hypot(P.ex - u.x, P.ey - u.y) : 0;
      if (d < bd) { bd = d; best = P; }
    }
    return best;
  }

  // k peut-il gagner (x, y) depuis l'île `isle` ? (même île, ou un port qui y mène)
  canSail(k, isle, x, y) {
    const b = this.isleAt(x, y);
    if (!b) return false;
    if (b === isle) return true;
    return !!this.portFor(k, isle, x, y);
  }

  // Depuis n'importe laquelle de ses îles (pour la guerre et le commerce lointain).
  reaches(k, x, y) {
    const b = this.isleAt(x, y);
    if (!k || !b) return false;
    for (const c of k.settlements) if (!c.dead && this.isleAt(c.x, c.y) === b) return true;
    const seas = this.isleSeas && this.isleSeas.get(b);
    return !!seas && this.portsOf(k).some((P) => seas.has(P.sea));
  }

  // Une flotte mouille à chaque port (un navire au moins, même sans passager).
  dockFleet() {
    for (const k of this.game.kingdoms.alive) {
      k._ports = null;
      for (const P of this.portsOf(k)) {
        if (this.boats.some((o) => o.state === 'dock' && Math.hypot(o.x - P.bx, o.y - P.by) < 1.2)) continue;
        if (this.boats.filter((o) => o.kingdom === k).length >= MAX_FLEET) break;
        const b = new Boat(P.bx, P.by, null, k, k.faction, k.banner);
        b.setKind('war', this.game.tech.has(k, 'gunpowder')); // la flotte du port garde la rade
        b.port = P;
        b.face(P.bx - P.ex, P.by - P.ey);
        this.boats.push(b);
      }
    }
  }

  board(u, T) {
    const g = this.game, k = this.kingdomOf(u);
    let boat = this.boats.find((o) => o.state === 'dock' && o.kingdom === k && o.faction === (k ? o.faction : u.faction) && o.trip && o.trip.key === T.key && o.passengers.length < CAP);
    if (!boat) {
      // un navire à quai, libre, dans ce même port
      boat = this.boats.find((o) => o.state === 'dock' && o.kingdom === k && !o.passengers.length && Math.hypot(o.x - T.wx, o.y - T.wy) < 3);
      if (boat) { boat.trip = T; boat.x = T.wx; boat.y = T.wy; }
    }
    if (!boat) {
      if (this.boats.filter((o) => o.kingdom === k).length >= MAX_FLEET) { u.vx = u.vy = 0; u.setState('idle'); return; } // il attend un navire
      const banner = k ? k.banner : FACTIONS[u.faction].banner;
      boat = new Boat(T.wx + (T.port ? 0 : rand(-0.2, 0.2)), T.wy + (T.port ? 0 : rand(-0.2, 0.2)), T, k, u.faction, banner);
      boat.port = T.port || null;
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
        } else if ((b.idleT += dt) > 90 && !this.moored(b)) { this.boats.splice(i, 1); g.effects.bits(b.sx, b.sy - 4, ['#946036', '#6e4424'], 6); }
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

  // Un navire à quai dans un port de son royaume y reste (le premier de chaque port).
  moored(b) {
    if (!b.port || !b.kingdom || b.kingdom.fallen) return false;
    const P = this.portsOf(b.kingdom).find((p) => p.tx === b.port.tx && p.ty === b.port.ty);
    if (!P) return false;
    return this.boats.find((o) => o.state === 'dock' && o.port && o.port.tx === P.tx && o.port.ty === P.ty) === b;
  }

  depart(b) {
    const P = b.passengers;
    const war = P.filter((u) => u.raid && u.role === 'soldier').length, merch = P.some((u) => u.job === 'merchant');
    b.setKind(war ? 'war' : merch ? 'trade' : P.some((u) => u.role === 'soldier') && P.every((u) => u.role === 'soldier') ? 'war' : 'colony', this.game.tech.has(b.kingdom, 'gunpowder'));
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
    if (T.port) { b.path.push({ x: T.port.bx, y: T.port.by }); b.port = T.port; }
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
      if (!a._fought || a._fought !== t) { a._fought = t; t._fought = t._fought || a; if (!a._told) { a._told = true; g.bus.emit('war', { kind: 'sea_battle', a: a.kingdom, b: t.kingdom, at: a }); } }
      if (t.hp <= 0) this.sink(t, crew[0]);
    }
    this.cannons(0.6);
  }

  // ---------------------------------------------------------------- canons
  // Galions (poudre à canon) : une bordée vers un navire ennemi, ou vers les ennemis sur la
  // rive (débarquement, côtes) ; ports : la batterie tire sur les navires des royaumes en guerre.
  cannons(dt) {
    const g = this.game, D = g.diplomacy;
    for (const a of this.boats) {
      // la poudre vient d'être découverte : la flotte au port reçoit ses canons
      if (a.state === 'dock' && a.kind === 'war' && !a.cannon && !a.passengers.length && g.tech.has(a.kingdom, 'gunpowder')) a.setKind('war', true);
      if (!a.cannon || (a.state !== 'sail' && a.state !== 'back')) continue;
      if ((a.gunT = (a.gunT || 0) - dt) > 0) continue;
      const crew = this.crew(a);
      if (!crew.length) continue;
      let t = null, bd = GUN_RANGE;
      for (const o of this.boats) {
        if (o === a || o.state === 'sink' || !o.passengers.length) continue;
        const d = Math.hypot(o.x - a.x, o.y - a.y);
        if (d < bd && this.hostileBoats(a, o)) { bd = d; t = o; }
      }
      if (t) { this.broadside(a, t, crew[0], 2); a.gunT = 2.6; continue; }
      // à défaut, ceux qui attendent sur la rive
      let u = null; bd = GUN_RANGE;
      for (const o of g.grid.query(a.x, a.y, GUN_RANGE, this.qa)) {
        if (!o.alive || o.aboard || o.ko) continue;
        const d = Math.hypot(o.x - a.x, o.y - a.y);
        if (d < bd && d > 1.2 && D.hostile(crew[0], o)) { bd = d; u = o; }
      }
      if (u) { this.broadside(a, u, crew[0], 2); a.gunT = 3.2; }
    }
    // batteries des ports
    for (const k of g.kingdoms.alive) {
      if (!g.tech.has(k, 'gunpowder')) continue;
      for (const P of this.portsOf(k)) {
        const key = P.ty * 4096 + P.tx, cd = (this.guns.get(key) || 0) - dt;
        this.guns.set(key, cd);
        if (cd > 0) continue;
        let t = null, bd = PORT_RANGE;
        for (const o of this.boats) {
          if (o.state === 'sink' || o.kingdom === k) continue;
          const d = Math.hypot(o.x - P.bx, o.y - P.by);
          if (d >= bd) continue;
          const foe = o.kingdom ? D.atWar(k, o.kingdom) : o.passengers.some((u) => u.raid && u.raid.target && u.raid.target.kingdom === k);
          if (foe) { bd = d; t = o; }
        }
        if (!t) continue;
        this.guns.set(key, 3);
        this.broadside({ x: P.bx - (P.bx - P.ex) * 0.4, y: P.by - (P.by - P.ey) * 0.4, kingdom: k, port: true }, t, null, 2);
      }
    }
  }

  // Bordée de n boulets de `from` (navire, ou point d'un port) vers `t` (navire ou guerrier) ;
  // le boulet vole en cloche et frappe à l'arrivée (on vise là où sera un navire en route).
  broadside(from, t, by, n) {
    const g = this.game, fx = g.effects, P = g.projectiles;
    const T = Math.hypot(t.x - from.x, t.y - from.y) / BALL_SPEED;
    let ax = t.x, ay = t.y;
    if (t.boat && t.state !== 'dock' && t.path && t.path.length) {
      const p = t.path[0], dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, SPEED * T);
      ax += (dx / d) * s; ay += (dy / d) * s;
    }
    const sx = (from.x - from.y) * 16, sy = (from.x + from.y) * 8;
    fx.smoke(sx, sy - 6);
    fx.sparks(sx, sy - 10, 6);
    fx.ring(sx, sy, 14, '#fff3b0', 0.2);
    g.shake(1.2);
    if (from.boat) from.flash = 0.06;
    for (let i = 0; i < n; i++) {
      const spec = { kind: 'ball', speed: BALL_SPEED, arc: true, onLand: (p) => this.impact(p, from, t, by) };
      P.launch({ x: from.x + (i - 0.5) * 0.3, y: from.y - (i - 0.5) * 0.3, faction: by ? by.faction : from.faction }, { x: ax + rand(-0.5, 0.5), y: ay + rand(-0.5, 0.5) }, spec);
      P.list[P.list.length - 1].delay = i * 0.18;
    }
  }

  // Impact d'un boulet : coque fracassée, gerbe d'eau, ou explosion sur la terre ferme.
  impact(p, from, t, by) {
    const g = this.game, fx = g.effects, W = g.world;
    const sx = (p.x - p.y) * 16, sy = (p.x + p.y) * 8 - W.groundZ(p.x, p.y);
    // un navire touché (la cible, ou un autre navire ennemi au point d'impact)
    for (const o of this.boats) {
      if (o.state === 'sink' || Math.hypot(o.x - p.x, o.y - p.y) > 0.9) continue;
      if (o !== t && (o.kingdom === from.kingdom || (from.kingdom && o.kingdom && !g.diplomacy.atWar(from.kingdom, o.kingdom)))) continue;
      const dmg = Math.round((from.port ? 26 : 22) * (from.kingdom ? from.kingdom.bonus.atk || 1 : 1));
      o.hp -= dmg;
      o.flash = 0.15;
      fx.bits(o.sx, o.sy - 8, ['#946036', '#6e4424', '#cc9e68', '#2a170c'], 10);
      fx.sparks(o.sx, o.sy - 10, 8);
      fx.smoke(o.sx, o.sy - 8);
      fx.text(o.sx, o.sy - 30, `-${dmg}`, '#ffb347');
      if (!o._shelled) { o._shelled = true; g.bus.emit('war', { kind: 'cannon', a: from.kingdom, b: o.kingdom, port: !!from.port, at: o }); }
      if (o.hp <= 0) this.sink(o, by && by.alive ? by : null, from.kingdom);
      return;
    }
    const i = W.idx(p.x | 0, p.y | 0);
    if (TILES[W.tiles[i]] && TILES[W.tiles[i]].liquid) {
      // gerbe d'eau
      fx.ring(sx, sy, 12, '#cfe6f6', 0.35);
      for (let k = 0; k < 10; k++) fx.parts.push({ x: sx + rand(-3, 3), y: sy + rand(-1, 1), z: 0, vx: rand(-14, 14), vy: rand(-4, 4), vz: rand(40, 80), life: rand(0.4, 0.7), max: 0.7, color: ['#ffffff', '#cfe6f6', '#8cc6ee'][k % 3], size: 1, stain: false, g: 220 });
      return;
    }
    // sur la terre : explosion, les ennemis alentour sont frappés
    fx.ring(sx, sy, 22, '#ffb347', 0.4);
    fx.sparks(sx, sy - 4, 12);
    fx.dust(sx, sy, 10);
    fx.smoke(sx, sy - 4);
    g.shake(2.5);
    if (!by || !by.alive) return;
    for (const o of g.grid.query(p.x, p.y, 1.2, this.qa)) {
      if (!o.alive || o.aboard || Math.hypot(o.x - p.x, o.y - p.y) > 1.2 || !g.diplomacy.hostile(by, o)) continue;
      g.combat.strike(by, o, { mult: 2.2, aoe: 1.2, knock: 8, shock: true });
      if (o.target === by) o.target = null; // le canonnier est en mer : on ne le poursuit pas
    }
  }

  sink(b, by, byK = by && this.kingdomOf(by)) {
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
    g.bus.emit('war', { kind: 'sunk', k: byK || null, lost: b.kingdom, n, what: b.name, at: { x: b.sx, y: b.sy } });
  }
}
