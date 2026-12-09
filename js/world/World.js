import { TILES } from './tiles.js';
import { OBJECTS } from './objects.js';

// usure d'un sentier, d'un chemin ; au-delà de BUILT, une route tracée exprès (rues, routes
// commerciales) qui ne s'efface pas ; les passants seuls ne dépassent jamais WORN
export const TRAIL = 60, ROAD = 150, WORN = 190, BUILT = 210;

// Le monde : grille de cases avec un type de sol, une hauteur (marches de 8 px) et un
// objet éventuel (arbre, rocher…). Positions des entités en tuiles.
export class World {
  constructor(w, h, seed) {
    this.w = w;
    this.h = h;
    this.seed = seed;
    this.tiles = new Uint8Array(w * h);
    this.levels = new Uint8Array(w * h);
    this.objs = new Uint16Array(w * h); // (plus de 256 sortes d'objets : maisons des démons, ruines…)
    this.objHp = new Uint8Array(w * h);  // ressources restantes dans l'objet
    this.reserved = new Map();           // case -> id de l'ouvrier qui s'en occupe
    this.owner = new Uint16Array(w * h); // case -> id de la colonie qui la possède (territoire)
    this.ownerVersion = 0;
    this._walk = null;                   // case praticable (1 octet par case), tenue à jour par setObj
    // routes : usure du sol (0..255) laissée par les passants, pavage (chaussées)
    this.road = new Uint8Array(w * h);
    this.pave = new Uint8Array(w * h);
    // version de chaque bloc de 8×8 cases : le sol est redessiné quand une route y change
    this.cw = Math.ceil(w / 8);
    this.ver = new Uint16Array(this.cw * Math.ceil(h / 8));
  }

  // ---- routes
  // palier d'une case : 0 rien, 1 sentier, 2 chemin, 3 route pavée
  roadStage(i) { const v = this.road[i]; return v >= ROAD ? (this.pave[i] ? 3 : 2) : v >= TRAIL ? 1 : 0; }

  // un passant use le sol (n = 1, un marchand et sa bête plus)
  wear(x, y, n = 1) {
    const i = (y | 0) * this.w + (x | 0), v = this.road[i];
    if (v >= WORN) return;
    const nv = v + n > WORN ? WORN : v + n;
    this.road[i] = nv;
    if ((v < TRAIL) !== (nv < TRAIL) || (v < ROAD) !== (nv < ROAD)) this.touch(i);
  }

  // le bloc de la case et ceux d'à côté (les bras des routes voisines changent aussi)
  // trace une route (rue, route commerciale) sur une suite de cases
  layRoad(cells, v = BUILT) {
    for (const c of cells) {
      const i = (c.y | 0) * this.w + (c.x | 0);
      if (i < 0 || i >= this.road.length || TILES[this.tiles[i]].liquid) continue;
      if (this.road[i] >= v) continue;
      const s0 = this.roadStage(i);
      this.road[i] = v;
      if (this.roadStage(i) !== s0) this.touch(i);
    }
  }

  touch(i) {
    const tx = i % this.w, ty = (i - tx) / this.w, H = this.ver.length / this.cw;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const bx = (tx + dx) >> 3, by = (ty + dy) >> 3;
      if ((bx !== tx >> 3 || by !== ty >> 3 || (!dx && !dy)) && bx >= 0 && by >= 0 && bx < this.cw && by < H) this.ver[by * this.cw + bx]++;
    }
  }

  // vitesse sur la case (sentier, chemin, route pavée)
  roadSpeed(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 1;
    const i = (y | 0) * this.w + (x | 0), v = this.road[i];
    return v < TRAIL ? 1 : v < ROAD ? 1.12 : this.pave[i] ? 1.35 : 1.22;
  }

  // Pose (ou retire, id = 0) un objet, avec sa réserve de ressources.
  setObj(tx, ty, id) {
    const i = ty * this.w + tx, o = OBJECTS[id], was = OBJECTS[this.objs[i]];
    this.objs[i] = id;
    if (this._walk) {
      this._walk[i] = this.cellWalk(i);
      // un grand bâtiment (emprise de 3×3) posé ou retiré : ses voisines changent aussi
      if ((o && o.foot) || (was && was.foot)) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = tx + dx, y = ty + dy;
          if ((dx || dy) && x >= 0 && y >= 0 && x < this.w && y < this.h) this._walk[y * this.w + x] = this.cellWalk(y * this.w + x);
        }
      }
    }
    this.objHp[i] = o ? Object.values(o.res || {}).reduce((a, b) => a + b, 0) || 1 : 0;
    this.reserved.delete(i);
  }

  // Éditeur de carte (onglet Terrain) : change le sol et la hauteur d'une case. L'eau noie
  // les objets et efface les routes ; la grille praticable et le bloc du sol sont mis à jour.
  paint(tx, ty, id, lv) {
    const i = ty * this.w + tx, T = TILES[id];
    if (this.tiles[i] === id && this.levels[i] === lv) return false;
    this.tiles[i] = id;
    this.levels[i] = lv;
    if (T.liquid) {
      this.road[i] = 0; this.pave[i] = 0;
      if (this.objs[i]) this.setObj(tx, ty, 0);
    }
    if (this._walk) this._walk[i] = this.cellWalk(i);
    this.touch(i);
    return true;
  }

  idx(tx, ty) { return ty * this.w + tx; }
  tile(tx, ty) { return this.tiles[ty * this.w + tx]; }
  setTile(tx, ty, id) { this.tiles[ty * this.w + tx] = id; this._walk = null; }
  level(tx, ty) { return this.levels[ty * this.w + tx]; }
  obj(tx, ty) { return this.objs[ty * this.w + tx]; }

  contains(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  // Hauteur du sol en pixels sous un point (pour poser les personnages dessus).
  groundZ(x, y) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return 0;
    return this.levels[ty * this.w + tx] * 8;
  }

  // Peut-on se tenir ici ? (pas dans l'eau, pas dans un mur ou une maison ; arbres et rochers se traversent)
  walkable(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return (this._walk || this.walkGrid())[(y | 0) * this.w + (x | 0)] === 1;
  }

  clampEntity(e) {
    const m = 0.2;
    if (e.x < m) e.x = m; else if (e.x > this.w - m) e.x = this.w - m;
    if (e.y < m) e.y = m; else if (e.y > this.h - m) e.y = this.h - m;
  }

  // Chemin de case en case (A*, 8 directions sans couper les coins), du point (x0, y0) à la
  // case de (x1, y1). Renvoie les centres des cases à traverser, ou null si introuvable.
  // Optimisé pour l'iPhone : tableaux typés réutilisés (aucune allocation par nœud), tas
  // binaire pour la liste ouverte, cases visitées marquées par un numéro de passage.
  // partial : si le budget de nœuds s'épuise avant le but, renvoie le chemin vers la case
  // explorée la plus proche du but (marqué .partial) au lieu de null ; null = vraiment inaccessible.
  findPath(x0, y0, x1, y1, maxNodes = 2500, partial = false) {
    const W = this.w, H = this.h, sx = Math.floor(x0), sy = Math.floor(y0), gx = Math.floor(x1), gy = Math.floor(y1);
    if (sx === gx && sy === gy) return [];
    if (sx < 0 || sy < 0 || sx >= W || sy >= H || gx < 0 || gy < 0 || gx >= W || gy >= H) return null;
    const n = W * H;
    if (!this.pf || this.pf.n !== n) {
      this.pf = { n, g: new Float32Array(n), from: new Int32Array(n), seen: new Uint32Array(n), shut: new Uint32Array(n), stamp: 0,
        heap: new Int32Array(4096), hf: new Float32Array(4096) };
    }
    const P = this.pf, G = P.g, FROM = P.from, SEEN = P.seen, SHUT = P.shut;
    if (++P.stamp >= 0xfffffff0) { SEEN.fill(0); SHUT.fill(0); P.stamp = 1; }
    const st = P.stamp, lv = this.levels, ok = this.walkGrid(), rd = this.road;
    const start = sy * W + sx, goal = gy * W + gx;
    let heap = P.heap, hf = P.hf, hn = 0;
    const push = (node, f) => {
      if (hn >= heap.length) {
        const nh = new Int32Array(heap.length * 2), nf = new Float32Array(heap.length * 2);
        nh.set(heap); nf.set(hf); heap = P.heap = nh; hf = P.hf = nf;
      }
      let i = hn++;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (hf[p] <= f) break;
        heap[i] = heap[p]; hf[i] = hf[p]; i = p;
      }
      heap[i] = node; hf[i] = f;
    };
    const pop = () => {
      const top = heap[0], ln = heap[--hn], lf = hf[hn];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= hn) break;
        if (c + 1 < hn && hf[c + 1] < hf[c]) c++;
        if (hf[c] >= lf) break;
        heap[i] = heap[c]; hf[i] = hf[c]; i = c;
      }
      heap[i] = ln; hf[i] = lf;
      return top;
    };
    const hdist = (x, y) => { const dx = Math.abs(gx - x), dy = Math.abs(gy - y); return dx > dy ? dx + 0.414 * dy : dy + 0.414 * dx; };
    SEEN[start] = st; G[start] = 0; FROM[start] = -1;
    push(start, hdist(sx, sy));
    let count = 0, best = start, bh = hdist(sx, sy);
    while (hn && count++ < maxNodes) {
      const cur = pop();
      if (SHUT[cur] === st) continue;
      SHUT[cur] = st;
      if (cur === goal) {
        const out = [];
        for (let c = goal; c !== start; c = FROM[c]) out.push({ x: (c % W) + 0.5, y: ((c / W) | 0) + 0.5 });
        return out.reverse();
      }
      const cx = cur % W, cy = (cur - cx) / W, gc = G[cur], lc = lv[cur];
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= W) continue;
          const ni = ny * W + nx;
          if (SHUT[ni] === st) continue;
          // la case d'arrivée peut être pleine (arbre, chantier) : on s'arrête à côté
          if (ni !== goal && !ok[ni]) continue;
          if (dx && dy && (!ok[cy * W + nx] || !ok[ny * W + cx])) continue;
          const d = lv[ni] - lc;
          // on préfère les routes (les chemins se renforcent d'eux-mêmes)
          const rv = rd[ni], ng = gc + (dx && dy ? 1.414 : 1) * (rv >= ROAD ? 0.6 : rv >= TRAIL ? 0.8 : 1) + (d < 0 ? -d : d) * 0.5;
          if (SEEN[ni] === st && G[ni] <= ng) continue;
          SEEN[ni] = st; G[ni] = ng; FROM[ni] = cur;
          const h = hdist(nx, ny);
          if (h < bh && ok[ni]) { bh = h; best = ni; }
          push(ni, ng + h);
        }
      }
    }
    // budget épuisé (pas d'impasse prouvée) : on avance déjà vers la case la plus proche du but
    if (partial && hn && best !== start && bh < hdist(sx, sy) - 1.5) {
      const out = [];
      for (let c = best; c !== start; c = FROM[c]) out.push({ x: (c % W) + 0.5, y: ((c / W) | 0) + 0.5 });
      out.reverse();
      out.partial = true;
      return out;
    }
    return null;
  }

  // Grille « praticable » (1 octet par case), calculée une fois puis tenue à jour par setObj.
  walkGrid() {
    if (this._walk) return this._walk;
    const n = this.w * this.h, out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = this.cellWalk(i);
    return (this._walk = out);
  }

  // Une case est-elle praticable ? Sol praticable, pas d'objet qui bloque (arbres et rochers se
  // traversent), et pas dans l'emprise d'un grand bâtiment voisin (foot).
  cellWalk(i) {
    if (!TILES[this.tiles[i]].walk) return 0;
    const o = OBJECTS[this.objs[i]];
    if (o && o.solid && !o.pass) return 0;
    const W = this.w, x = i % W, y = (i - x) / W;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= this.h) continue;
      const b = OBJECTS[this.objs[ny * W + nx]];
      if (b && b.foot) return 0;
    }
    return 1;
  }

  // Direction praticable la plus proche de celle voulue (contourne l'eau et les obstacles).
  // side : côté de contournement choisi la fois d'avant (on le garde, sinon on zigzague)
  steer(x, y, vx, vy, side = 1) {
    const sp = Math.hypot(vx, vy);
    if (!sp) return null;
    const a0 = Math.atan2(vy, vx), look = 0.45;
    for (let k = 0; k <= 8; k++) {
      for (const sgn of k ? [side, -side] : [1]) {
        const a = a0 + sgn * k * (Math.PI / 8);
        const cx = Math.cos(a), cy = Math.sin(a);
        if (this.walkable(x + cx * look, y + cy * look)) return [cx * sp, cy * sp, k ? sgn : 0];
      }
    }
    return [0, 0];
  }

  // Une case praticable proche d'un point (pour faire apparaître quelqu'un).
  nearestWalkable(x, y, r = 4) {
    if (this.walkable(x, y)) return { x, y };
    for (let d = 1; d <= r; d++) {
      for (let k = 0; k < 8 * d; k++) {
        const a = (k / (8 * d)) * Math.PI * 2, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        if (this.walkable(px, py)) return { x: Math.floor(px) + 0.5, y: Math.floor(py) + 0.5 };
      }
    }
    return null;
  }
}
