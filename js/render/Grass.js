import { makeBuffer, outlineBuffer, ramp, hash } from './raster.js';
import { TILES } from '../world/tiles.js';

// Touffes d'herbe (style grassFrames de BRAINLESS) qui ondulent au vent.
// Chaque touffe a une image par inclinaison (-1..3) et une version "rafale" (pointes claires).
const COLS = ramp('#2f6b2c', '#468a37', '#5fa843', '#85c95a');
const GUST = ramp('#2f6b2c', '#56993f', '#7cbf55', '#b4e27a');
// saisons : [couleurs, rafale, longueur des brins] (hiver : tiges sèches qui percent la neige)
const SEASON_COLS = [
  [ramp('#347a2e', '#4c9a3a', '#68b848', '#92d460'), ramp('#347a2e', '#5aa842', '#86cc5c', '#bcec82'), 1],
  [COLS, GUST, 1],
  [ramp('#5e5220', '#7c6c2a', '#9c8a36', '#c0aa50'), ramp('#5e5220', '#8a782e', '#b09a40', '#dcc464'), 0.9],
  [ramp('#3e3424', '#5a4c36', '#7a6a4e', '#a0906e'), ramp('#3e3424', '#625440', '#86765a', '#b0a07e'), 0.55],
];
const SWAY_MIN = -1, SWAY_MAX = 3;

const SHAPES = [
  [[-5, 7, -1], [-3, 10, 0], [-1, 12, 1], [1, 9, 0], [3, 11, 1], [5, 8, 2], [0, 6, 2], [-6, 5, 1]],
  [[-3, 6, 0], [-1, 8, 1], [1, 7, 1], [3, 5, 2], [0, 4, 2]],
  [[-4, 5, 0], [-2, 7, 1], [0, 9, 1], [2, 6, 2], [4, 7, 1]],
];

function tuft(shape, sway, gust, season = 1) {
  const [base, gc, k] = SEASON_COLS[season], cols = gust ? gc : base;
  const b = makeBuffer(22, 18);
  for (const [bx, len0, c] of shape) {
    const len = Math.max(2, Math.round(len0 * k));
    for (let i = 0; i < len; i++) {
      const k = i / len;
      const x = 11 + bx + Math.round(sway * k * k * 2 + (bx > 0 ? k * 1.5 : -k * 1.5));
      b.set(x, 16 - i, cols[Math.min(3, c + (k > 0.7 ? 1 : 0))]);
    }
  }
  return outlineBuffer(b, 0.4);
}

function toCanvas(buf) {
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  c.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
  return c;
}

export class Grass {
  constructor(wind) {
    this.wind = wind;
    this.sets = [];
    this.mix = null;
    this.framesOf(1);
  }

  // touffes d'une saison (faites une fois, petites : on garde les quatre)
  framesOf(season) {
    return this.sets[season] || (this.sets[season] = SHAPES.map((s) => {
      const row = [];
      for (let k = SWAY_MIN; k <= SWAY_MAX; k++) row.push([toCanvas(tuft(s, k, false, season)), toCanvas(tuft(s, k, true, season))]);
      return row;
    }));
  }

  // mix : SeasonMix (chaque touffe change de saison avec sa case)
  setSeason(mix) { this.mix = mix; this.framesOf(mix.from); this.framesOf(mix.to); }

  // Une touffe au plus par tuile : [présente, du, dv, forme + phase].
  setWorld(world) {
    this.world = world;
    const n = world.w * world.h;
    this.data = new Float32Array(n * 4);
    for (let ty = 0; ty < world.h; ty++) for (let tx = 0; tx < world.w; tx++) this.refresh(tx, ty);
  }

  // touffe d'une case (refaite quand l'éditeur de carte change son sol)
  refresh(tx, ty) {
    const world = this.world, o = (ty * world.w + tx) * 4;
    const t = TILES[world.tile(tx, ty)];
    // pas de touffe sous un objet (arbre, rocher…)
    this.data[o] = !world.obj(tx, ty) && hash(tx, ty, 91) < (t.tufts || 0) ? 1 : 0;
    this.data[o + 1] = 0.2 + hash(tx, ty, 92) * 0.6;
    this.data[o + 2] = 0.2 + hash(tx, ty, 93) * 0.6;
    this.data[o + 3] = ((hash(tx, ty, 94) * SHAPES.length) | 0) + hash(tx, ty, 95) * 0.99;
  }

  // Touffe de la tuile (tx, ty) si elle existe.
  draw(b, tx, ty, t) {
    const o = (ty * this.world.w + tx) * 4, D = this.data;
    if (!D[o]) return;
    if (this.world.road[ty * this.world.w + tx] >= 60) return; // foulée par les passants (TRAIL)
    const x = tx + D[o + 1], y = ty + D[o + 2];
    const sx = (x - y) * 16, sy = (x + y) * 8 - this.world.level(tx, ty) * 8;
    const v = D[o + 3] | 0;
    this.wind.sample(sx, sy, t, (D[o + 3] - v) * 6.28);
    let s = Math.round(this.wind.sway);
    if (s < SWAY_MIN) s = SWAY_MIN; else if (s > SWAY_MAX) s = SWAY_MAX;
    const frames = this.sets[this.mix ? this.mix.seasonAt(tx, ty) : 1];
    b.drawImage(frames[v][s - SWAY_MIN][this.wind.gust > 0.3 ? 1 : 0], Math.round(sx) - 11, Math.round(sy) - 15);
  }
}
