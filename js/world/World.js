import { TILES } from './tiles.js';
import { OBJECTS } from './objects.js';

// Le monde : grille de cases avec un type de sol, une hauteur (marches de 8 px) et un
// objet éventuel (arbre, rocher…). Positions des entités en tuiles.
export class World {
  constructor(w, h, seed) {
    this.w = w;
    this.h = h;
    this.seed = seed;
    this.tiles = new Uint8Array(w * h);
    this.levels = new Uint8Array(w * h);
    this.objs = new Uint8Array(w * h);
    this.objHp = new Uint8Array(w * h);  // ressources restantes dans l'objet
    this.reserved = new Map();           // case -> id de l'ouvrier qui s'en occupe
    this.owner = new Uint16Array(w * h); // case -> id de la colonie qui la possède (territoire)
    this.ownerVersion = 0;
  }

  // Pose (ou retire, id = 0) un objet, avec sa réserve de ressources.
  setObj(tx, ty, id) {
    const i = ty * this.w + tx, o = OBJECTS[id];
    this.objs[i] = id;
    this.objHp[i] = o ? Object.values(o.res || {}).reduce((a, b) => a + b, 0) || 1 : 0;
    this.reserved.delete(i);
  }

  idx(tx, ty) { return ty * this.w + tx; }
  tile(tx, ty) { return this.tiles[ty * this.w + tx]; }
  setTile(tx, ty, id) { this.tiles[ty * this.w + tx] = id; }
  level(tx, ty) { return this.levels[ty * this.w + tx]; }
  obj(tx, ty) { return this.objs[ty * this.w + tx]; }

  contains(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  // Hauteur du sol en pixels sous un point (pour poser les personnages dessus).
  groundZ(x, y) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return 0;
    return this.levels[ty * this.w + tx] * 8;
  }

  // Peut-on se tenir ici ? (pas dans l'eau, pas dans un arbre ou un rocher)
  walkable(x, y) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return false;
    const i = ty * this.w + tx;
    if (!TILES[this.tiles[i]].walk) return false;
    const o = OBJECTS[this.objs[i]];
    return !(o && o.solid);
  }

  clampEntity(e) {
    const m = 0.2;
    if (e.x < m) e.x = m; else if (e.x > this.w - m) e.x = this.w - m;
    if (e.y < m) e.y = m; else if (e.y > this.h - m) e.y = this.h - m;
  }

  // Direction praticable la plus proche de celle voulue (contourne l'eau et les obstacles).
  steer(x, y, vx, vy) {
    const sp = Math.hypot(vx, vy);
    if (!sp) return null;
    const a0 = Math.atan2(vy, vx), look = 0.45;
    for (let k = 0; k <= 8; k++) {
      for (const sgn of k ? [1, -1] : [1]) {
        const a = a0 + sgn * k * (Math.PI / 8);
        const cx = Math.cos(a), cy = Math.sin(a);
        if (this.walkable(x + cx * look, y + cy * look)) return [cx * sp, cy * sp];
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
