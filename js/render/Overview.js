import { TILES } from '../world/tiles.js';
import { OBJECTS } from '../world/objects.js';
import { hash, hex } from './raster.js';

// Vue de carte (très dézoomé, jusqu'à voir tout le monde, l'Europe entière) : le monde est
// dessiné une fois dans une image en losange iso, une case = un petit losange plein (relief en
// marches, flancs plus sombres, forêts, territoires des royaumes), puis agrandie sans lissage.
// Refaite quand le terrain ou les frontières changent (au plus toutes les 1,5 s) et de temps en
// temps (arbres coupés, villages). Mémoire bornée : ~1/4 de pixel de jeu, 1/8 sur les immenses
// mondes ; rendue (width = height = 0) quand le monde change.

export class Overview {
  constructor() {
    this.canvas = null;
    this.world = null;
    this.key = -1;
    this.built = 0;
  }

  // échelle de l'image (pixels d'image par pixel de jeu)
  scaleFor(world) { return (world.w + world.h) * 16 / 4 <= 2400 ? 1 / 4 : 1 / 8; }

  stamp(world) {
    let v = world.ownerVersion * 7919;
    for (let i = 0; i < world.ver.length; i++) v = (v + world.ver[i] * (i + 1)) | 0;
    return v;
  }

  update(game, now) {
    const w = game.world;
    if (w !== this.world) {
      if (this.canvas) this.canvas.width = this.canvas.height = 0;
      this.canvas = null;
      this.world = w;
      this.key = -1;
    }
    const key = this.stamp(w);
    if (this.canvas && ((key === this.key && now - this.built < 8000) || now - this.built < 1500)) return;
    this.key = key;
    this.built = now;
    this.build(game);
  }

  build(game) {
    const w = game.world, s = this.scaleFor(w), tw = 32 * s, th = 16 * s, lh = 8 * s;
    const W = Math.ceil((w.w + w.h) * 16 * s) + 2, H = Math.ceil((w.w + w.h) * 8 * s + 4 * 8 * s) + 2;
    this.s = s;
    this.ox = w.h * 16 * s; // x image de la case (0, 0)
    this.oy = 4 * 8 * s;    // marge pour le relief le plus haut
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = W;
      this.canvas.height = H;
      this.ctx = this.canvas.getContext('2d');
    }
    const img = this.ctx.createImageData(W, H), d = img.data;
    const kcol = new Map(), K = game.kingdoms;
    const put = (x, y, r, g, b) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const p = (y * W + x) * 4;
      d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
    };
    // largeur de chaque rangée du petit losange
    const rows = [];
    for (let k = 0; k < th; k++) rows.push(Math.max(2, Math.round(tw * (k < th / 2 ? (k + 1) / (th / 2) : (th - k) / (th / 2)))));
    // diagonale par diagonale : les cases de devant recouvrent celles de derrière
    for (let dsum = 0; dsum <= w.w + w.h - 2; dsum++) {
      for (let tx = Math.max(0, dsum - w.h + 1); tx <= Math.min(w.w - 1, dsum); tx++) {
        const ty = dsum - tx, i = ty * w.w + tx, t = TILES[w.tiles[i]], o = OBJECTS[w.objs[i]], lv = w.levels[i];
        const g = hash(tx, ty, 17);
        let c = t.top[g < 0.15 ? 1 : g > 0.93 ? 3 : 2];
        if (o && (o.art === 'oak' || o.art === 'pine')) c = t.top[0];
        let r = c[0], gg = c[1], b = c[2];
        if (w.owner[i] && K) {
          const k = K.kingdomAt(tx, ty);
          if (k && k.color) {
            let kc = kcol.get(k.color);
            if (!kc) kcol.set(k.color, (kc = hex(k.color)));
            const a = o && o.building ? 0.8 : 0.3;
            r += (kc[0] - r) * a; gg += (kc[1] - gg) * a; b += (kc[2] - b) * a;
          }
        } else if (o && o.building) { r = 150; gg = 104; b = 64; }
        const cx = Math.round(this.ox + (tx - ty) * 16 * s), cy = Math.round(this.oy + (tx + ty) * 8 * s - lv * lh);
        // flanc (falaise) : le losange répété vers le bas en plus sombre, puis le dessus
        const side = t.side ? t.side[1] : null, sh = Math.round(lv * lh);
        if (side) for (let j = sh; j >= 1; j--) for (let k = th >> 1; k < th; k++) {
          const rw = rows[k], x0 = cx - (rw >> 1);
          for (let x = x0; x < x0 + rw; x++) { const dk = x < cx ? 0.62 : 0.85; put(x, cy + k + j, side[0] * dk, side[1] * dk, side[2] * dk); }
        }
        for (let k = 0; k < th; k++) {
          const rw = rows[k], x0 = cx - (rw >> 1);
          for (let x = x0; x < x0 + rw; x++) put(x, cy + k, r, gg, b);
        }
      }
    }
    this.ctx.putImageData(img, 0, 0);
  }

  // Dessine la carte dans le canevas de l'écran (left, top : coin haut gauche en pixels de jeu).
  draw(ctx, game, left, top, z) {
    const s = this.s, k = z / s;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, Math.round((-this.ox / s - left) * z), Math.round((-this.oy / s - top) * z), Math.round(this.canvas.width * k), Math.round(this.canvas.height * k));
    // les êtres : un point à la couleur de leur royaume (armées et villages qui bougent)
    const R = Math.max(2, Math.round(z * 24)), W = ctx.canvas.width, H = ctx.canvas.height;
    for (const u of game.units) {
      if (!u.alive || u.aboard) continue;
      const sx = (u.sx - left) * z, sy = (u.sy - top) * z;
      if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
      const kg = u.home && u.home.kingdom;
      ctx.fillStyle = '#1c140e';
      ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - R, R + 2, R + 2);
      ctx.fillStyle = kg && kg.color ? kg.color : '#f4ecd8';
      ctx.fillRect(Math.round(sx), Math.round(sy) - R + 1, R, R);
    }
  }

  release() {
    if (this.canvas) this.canvas.width = this.canvas.height = 0;
    this.canvas = null;
    this.world = null;
  }
}
