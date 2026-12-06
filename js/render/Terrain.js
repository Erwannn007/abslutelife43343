import { CONFIG } from '../config.js';
import { TILES, MAX_LEVEL } from '../world/tiles.js';
import { tileBuffer, waterBuffer, roadBuffer } from './tileArt.js';
import { hash } from './raster.js';
import { STAGES } from './seasonMix.js';
import { TRAIL } from '../world/World.js';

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
  constructor(world, mix) {
    this.world = world;
    this.land = new Map();
    this.water = new Map();
    this.art = new Map();
    this.from = this.to = 1;
    this.mix = mix;
    this.rng = null;
    this.last = new Float64Array(Math.ceil(world.w / N) * Math.ceil(world.h / N)).fill(-1); // dernière image de terre de chaque morceau
    this.ncx = Math.ceil(world.w / N);
    this.ncy = Math.ceil(world.h / N);
    // quels morceaux contiennent de l'eau
    this.hasWater = new Uint8Array(this.ncx * this.ncy);
    for (let ty = 0; ty < world.h; ty++) for (let tx = 0; tx < world.w; tx++) {
      if (TILES[world.tile(tx, ty)].liquid) this.hasWater[Math.floor(ty / N) * this.ncx + Math.floor(tx / N)] = 1;
    }
  }

  // Une case retouchée (éditeur de carte) : son bloc a peut-être maintenant de l'eau.
  changed(tx, ty) {
    if (TILES[this.world.tile(tx, ty)].liquid) this.hasWater[Math.floor(ty / N) * this.ncx + Math.floor(tx / N)] = 1;
  }

  // petites images de cases, par saison (seules les deux saisons du fondu sont gardées)
  tileArt(id, v, sideH, season) {
    const key = `${season}|${id}|${v}|${sideH}`;
    let c = this.art.get(key);
    if (!c) { c = toCanvas(tileBuffer(TILES[id], v, sideH, season)); this.art.set(key, c); }
    return c;
  }

  // saisons du fondu en cours ; la mémoire des cases des autres saisons est rendue (l'eau se garde)
  setSeason(from, to) {
    if (from === this.from && to === this.to) return;
    this.from = from; this.to = to;
    for (const [k, c] of this.art) {
      let ch = k.charCodeAt(0) - 48;
      if (k[0] === 'r') ch = k.charCodeAt(k.length - 1) - 48; // routes : la saison est à la fin
      if (ch >= 0 && ch < 4 && ch !== from && ch !== to) { c.width = 0; c.height = 0; this.art.delete(k); }
    }
  }

  // seuils du fondu extrêmes d'un morceau : hors de cet intervalle, le morceau est d'une seule saison
  range(cx, cy) {
    const i = cy * this.ncx + cx;
    if (!this.rng) {
      this.rng = new Float32Array(this.ncx * this.ncy * 2);
      const w = this.world, thr = this.mix.thr;
      for (let k = 0; k < this.ncx * this.ncy; k++) {
        const x0 = (k % this.ncx) * N, y0 = ((k / this.ncx) | 0) * N;
        let lo = 1, hi = 0;
        for (let ty = y0; ty < Math.min(w.h, y0 + N); ty++) for (let tx = x0; tx < Math.min(w.w, x0 + N); tx++) {
          const v = thr[ty * w.w + tx]; if (v < lo) lo = v; if (v > hi) hi = v;
        }
        this.rng[k * 2] = lo; this.rng[k * 2 + 1] = hi;
      }
    }
    return i * 2;
  }

  roadArt(stage, mask, v, season) {
    const key = `r${stage}|${mask}|${v}|${season}`;
    let c = this.art.get(key);
    if (!c) { c = toCanvas(roadBuffer(stage, mask, v, season)); this.art.set(key, c); }
    return c;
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

  // mix : SeasonMix (saisons et marche du fondu)
  draw(b, left, top, bw, bh, t) {
    const mix = this.mix;
    this.builds = 0;
    this.setSeason(mix.from, mix.to);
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
      // l'eau aussi suit la version du bloc (l'éditeur de carte peut y creuser ou y combler)
      const base = ((cy * this.ncx + cx) * 4096 + (this.world.ver[cy * this.world.cw + cx] & 4095)) * 4;
      // l'image d'eau pas encore cuite : on garde une autre image de la même eau (jamais de trou)
      let c = this.cached(this.water, base + frame, () => this.build(cx, cy, frame));
      for (let f = 1; !c && f < WATER_FRAMES; f++) c = this.water.get(base + (frame + f) % WATER_FRAMES);
      if (!c) c = this.cached(this.water, base + frame, () => this.build(cx, cy, frame), true);
      b.drawImage(c, o.x, o.y);
    }
    // la terre : clé = morceau, saison de départ, marche du fondu (0 = saison pure). Un morceau pas
    // encore recuit garde sa dernière image le temps d'être refait (jamais de trou).
    if (mix.blending) this.builds -= 3; // le fondu demande plus de cuissons
    const st = mix.stage / STAGES;
    for (const [cx, cy, o] of vis) {
      const ci = cy * this.ncx + cx, base = (ci * 4096 + (this.world.ver[cy * this.world.cw + cx] & 4095)) * 64;
      let from = mix.from, stage = mix.stage;
      if (stage) {
        const r = this.range(cx, cy);
        if (this.rng[r] >= st) stage = 0;                       // aucune case n'a encore changé
        else if (this.rng[r + 1] < st) { from = mix.to; stage = 0; } // toutes ont changé
      }
      const key = base + from * 16 + stage, make = () => this.build(cx, cy, -1, from, stage);
      let c = this.cached(this.land, key, make);
      if (!c && this.last[ci] >= 0) c = this.land.get(this.last[ci]);
      if (!c) c = this.cached(this.land, key, make, true);
      if (this.land.get(key) === c) this.last[ci] = key;
      b.drawImage(c, o.x, o.y);
    }
  }

  // frame >= 0 : couche d'eau ; frame = -1 : couche de terre.
  build(cx, cy, frame, from = 1, stage = 0) {
    const thr = this.mix.thr, to = (from + 1) & 3, st = stage / STAGES;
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
          const season = stage && thr[ty * w.w + tx] < st ? to : from;
          ctx.drawImage(this.tileArt(id, v, lv * 8 + (edge ? EDGE_H : 0), season), x, y);
          const i = ty * w.w + tx, rs = w.road[i] >= TRAIL ? w.roadStage(i) : 0;
          if (rs) {
            // bras vers les voisins de même hauteur qui ont une route
            let mask = 0;
            const link = (j, bit) => { if (w.road[j] >= TRAIL && w.levels[j] === lv && !TILES[w.tiles[j]].liquid) mask |= bit; };
            if (ty > 0) link(i - w.w, 1);
            if (tx < w.w - 1) link(i + 1, 2);
            if (ty < w.h - 1) link(i + w.w, 4);
            if (tx > 0) link(i - 1, 8);
            ctx.drawImage(this.roadArt(rs, mask, v & 3, season), x, y);
          }
        }
      }
    }
    return c;
  }
}
