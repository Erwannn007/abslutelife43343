import { CONFIG } from '../config.js';
import { TILES, MAX_LEVEL } from '../world/tiles.js';
import { tileBuffer, waterBuffer } from './tileArt.js';
import { hash } from './raster.js';

const N = 8;                    // tuiles par côté de morceau
const TOP = MAX_LEVEL * 8;      // marge en haut pour les cases surélevées
const EDGE_H = 15;              // flanc supplémentaire au bord du monde
const CW = N * 32;
const CH = TOP + N * 16 + MAX_LEVEL * 8 + EDGE_H + 2;
const VARIANTS = 8;
const WATER_FRAMES = 4;

function toCanvas(buf) {
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  c.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
  return c;
}

// Sol isométrique en relief, assemblé en morceaux 8x8 mis en cache (LRU).
// L'eau est une couche à part (animée, 4 images), dessinée sous la terre : les falaises
// des rives retombent ainsi par-dessus l'eau.
export class Terrain {
  constructor(world) {
    this.world = world;
    this.land = new Map();
    this.water = new Map();
    this.art = new Map();
    this.season = 1;
    this.ncx = Math.ceil(world.w / N);
    this.ncy = Math.ceil(world.h / N);
    // quels morceaux contiennent de l'eau
    this.hasWater = new Uint8Array(this.ncx * this.ncy);
    for (let ty = 0; ty < world.h; ty++) for (let tx = 0; tx < world.w; tx++) {
      if (TILES[world.tile(tx, ty)].liquid) this.hasWater[Math.floor(ty / N) * this.ncx + Math.floor(tx / N)] = 1;
    }
  }

  // cases de la saison en cours (celles des autres saisons sont oubliées au changement)
  tileArt(id, v, sideH) {
    const key = `${id}|${v}|${sideH}`;
    let c = this.art.get(key);
    if (!c) { c = toCanvas(tileBuffer(TILES[id], v, sideH, this.season)); this.art.set(key, c); }
    return c;
  }

  setSeason(season) {
    if (season === this.season) return;
    this.season = season;
    // les petites images de cases de l'ancienne saison : la mémoire est rendue (l'eau se garde)
    for (const [k, c] of this.art) if (k.charCodeAt(0) !== 119) { c.width = 0; c.height = 0; this.art.delete(k); }
  }

  waterArt(id, v, f) {
    const key = `w${id}|${v}|${f}`;
    let c = this.art.get(key);
    if (!c) { c = toCanvas(waterBuffer(TILES[id], f, v)); this.art.set(key, c); }
    return c;
  }

  // Coin haut-gauche (px iso) du morceau (cx, cy).
  origin(cx, cy) {
    const i0 = cx * N, j0 = cy * N;
    return { x: (i0 - j0 - N) * 16, y: (i0 + j0) * 8 - TOP };
  }

  // force : on cuit même si le budget de l'image est épuisé (sinon un trou noir apparaîtrait)
  cached(map, key, make, force = false) {
    let c = map.get(key);
    if (c) { map.delete(key); map.set(key, c); return c; }
    if (!force && this.builds >= CONFIG.TERRAIN.buildsPerFrame) return null;
    this.builds++;
    c = make();
    map.set(key, c);
    if (map.size > CONFIG.TERRAIN.cacheSize) {
      const k = map.keys().next().value, old = map.get(k);
      map.delete(k);
      // sur iPhone, la mémoire des canvas est comptée serré : on la rend tout de suite
      if (old) { old.width = 0; old.height = 0; }
    }
    return c;
  }

  draw(b, left, top, bw, bh, t, season = 1) {
    this.builds = 0;
    this.setSeason(season);
    const frame = Math.floor(t * 3) % WATER_FRAMES;
    const maxD = this.ncx + this.ncy - 2;
    const vis = [];
    for (let d = 0; d <= maxD; d++) {
      for (let cx = Math.max(0, d - this.ncy + 1); cx <= Math.min(this.ncx - 1, d); cx++) {
        const cy = d - cx, o = this.origin(cx, cy);
        if (o.x > left + bw || o.x + CW < left || o.y > top + bh || o.y + CH < top) continue;
        vis.push([cx, cy, o]);
      }
    }
    // 1) l'eau, 2) la terre par-dessus (dans l'ordre des diagonales)
    for (const [cx, cy, o] of vis) {
      if (!this.hasWater[cy * this.ncx + cx]) continue;
      const base = (cy * 4096 + cx) * 4;
      // l'image d'eau pas encore cuite : on garde une autre image de la même eau (jamais de trou)
      let c = this.cached(this.water, base + frame, () => this.build(cx, cy, frame));
      for (let f = 1; !c && f < WATER_FRAMES; f++) c = this.water.get(base + (frame + f) % WATER_FRAMES);
      if (!c) c = this.cached(this.water, base + frame, () => this.build(cx, cy, frame), true);
      b.drawImage(c, o.x, o.y);
    }
    // la terre de la saison : un morceau pas encore refait garde son image d'une autre saison
    // le temps d'être recuit (le changement de saison se propage ainsi en quelques images)
    for (const [cx, cy, o] of vis) {
      const base = (cy * 4096 + cx) * 4;
      let c = this.cached(this.land, base + this.season, () => this.build(cx, cy, -1));
      for (let s = 1; !c && s < 4; s++) c = this.land.get(base + ((this.season + s) & 3));
      if (!c) c = this.cached(this.land, base + this.season, () => this.build(cx, cy, -1), true);
      b.drawImage(c, o.x, o.y);
    }
  }

  // frame >= 0 : couche d'eau ; frame = -1 : couche de terre.
  build(cx, cy, frame) {
    const w = this.world, c = document.createElement('canvas');
    c.width = CW;
    c.height = CH;
    const ctx = c.getContext('2d');
    const o = this.origin(cx, cy);
    for (let d = 0; d <= 2 * (N - 1); d++) {
      for (let i = 0; i < N; i++) {
        const j = d - i;
        if (j < 0 || j >= N) continue;
        const tx = cx * N + i, ty = cy * N + j;
        if (tx >= w.w || ty >= w.h) continue;
        const id = w.tile(tx, ty), tile = TILES[id];
        const v = (hash(tx, ty, w.seed) * VARIANTS) | 0;
        const lv = w.level(tx, ty);
        const x = (tx - ty) * 16 - 16 - o.x, y = (tx + ty) * 8 - lv * 8 - o.y;
        if (frame >= 0) {
          if (tile.liquid) ctx.drawImage(this.waterArt(id, v, frame), x, y + 3);
        } else if (!tile.liquid) {
          const edge = tx === w.w - 1 || ty === w.h - 1;
          ctx.drawImage(this.tileArt(id, v, lv * 8 + (edge ? EDGE_H : 0)), x, y);
        }
      }
    }
    return c;
  }
}
