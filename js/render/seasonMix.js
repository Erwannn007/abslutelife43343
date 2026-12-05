// Passage d'une saison à l'autre : au lieu de tout basculer d'un coup, chaque case change
// à son propre moment (seuil = bruit doux par plaques + un peu de grain), si bien que la
// neige gagne par taches, que les feuilles roussissent bosquet par bosquet, etc.
// Sol, herbe et arbres lisent tous la même règle : `seasonAt(tx, ty)`.
import { hash } from './raster.js';

export const BLEND = 0.2;   // part de saison de part et d'autre de la frontière (6 s sur 15 s)
export const STAGES = 10;   // marches du fondu (le sol est recuit à chaque marche)
const CELL = 7;             // taille des plaques (cases)

const smooth = (t) => t * t * (3 - 2 * t);

// bruit de valeur (0..1) interpolé en douceur entre les nœuds d'une grille
function valueNoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export class SeasonMix {
  constructor() { this.from = 1; this.to = 1; this.stage = 0; this.thr = null; this.w = 0; }

  setWorld(world) {
    const w = world.w, h = world.h, thr = new Float32Array(w * h);
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
      const n = 0.65 * valueNoise(tx / CELL, ty / CELL, world.seed + 501) + 0.35 * valueNoise(tx / 2.5, ty / 2.5, world.seed + 502);
      // étalé sur 0..1 (le bruit se tasse au milieu), plus un grain par case
      const v = (n - 0.5) * 2.2 + 0.5 + (hash(tx, ty, world.seed + 503) - 0.5) * 0.18;
      thr[ty * w + tx] = Math.min(0.999, Math.max(0.001, v));
    }
    this.thr = thr; this.w = w;
  }

  // m = { from, to, p } (Time.seasonMix) ; p est ramené en marches
  set(m) {
    this.from = m.from; this.to = m.to;
    this.stage = m.from === m.to ? 0 : Math.min(STAGES, Math.floor(m.p * (STAGES + 1)));
    if (this.stage >= STAGES) { this.from = this.to; this.stage = 0; }
  }

  get blending() { return this.stage > 0; }

  // saison montrée par la case
  seasonAt(tx, ty) {
    if (!this.stage) return this.from;
    return this.thr[ty * this.w + tx] < this.stage / STAGES ? this.to : this.from;
  }
}
