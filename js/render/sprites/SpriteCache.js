import { renderModel } from '../raster.js';
import { MODELS } from '../models/index.js';
import { dirFacing } from '../iso.js';
import { silhouette, cropToContent } from '../pixel.js';
import { SIZES } from '../../entities/personality.js';

// Cadre de cuisson d'un humain (large pour les colosses de haut niveau ; rogné ensuite).
export const SPRITE = { W: 112, H: 112, AX: 56, AY: 90 };
export const HEAD_HEIGHT = 30;
const MAX_CACHED = 6000; // au-delà, les images les plus anciennes sont oubliées (recuites si besoin)

// Échelle d'affichage d'un soldat (équipement du niveau x taille).
export function scaleOf(type, level, size = 'normal') {
  return MODELS[type.model].looks[level - 1].scale * SIZES[size].scale;
}

// Hauteur du haut de la tête au-dessus des pieds, en pixels (barres de vie, toucher).
export function headHeightOf(u) {
  return Math.round((MODELS[u.type.model].headHeight || HEAD_HEIGHT) * scaleOf(u.type, u.level, u.persona.size));
}

export function animMeta(type, anim) { return MODELS[type.model].anims[anim]; }

// Image à afficher pour un temps d'animation donné.
export function frameAt(meta, time) {
  const i = Math.floor(time * meta.fps);
  if (meta.once) return { index: Math.min(meta.frames - 1, i), done: i >= meta.frames };
  return { index: i % meta.frames, done: false };
}

// Rogne un buffer au plus près du dessin (beaucoup moins de mémoire).
function cropped(buf) {
  const { w, h, data } = buf;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  c.getContext('2d').putImageData(new ImageData(data, w, h), -x0, -y0);
  return { img: c, ox: SPRITE.AX - x0, oy: SPRITE.AY - y0 };
}

// Cuit les sprites à la demande (niveau x animation x 8 directions x images) et les garde en mémoire.
export class SpriteCache {
  constructor() {
    this.map = new Map();
    this.icons = new Map();
  }

  // variant = { fem, scars[], key } : apparence propre à l'individu (sexe, cicatrices).
  get(type, level, anim, dir, frame, flash = false, size = 'normal', variant = null) {
    const vk = variant ? variant.key : '';
    const key = `${type.id}|${level}|${size}|${vk}|${anim}|${dir}|${frame}|${flash ? 1 : 0}`;
    let s = this.map.get(key);
    if (s) return s;
    if (flash) {
      const base = this.get(type, level, anim, dir, frame, false, size, variant);
      s = { img: silhouette(base.img, '#ffffff'), ox: base.ox, oy: base.oy };
    } else {
      const M = MODELS[type.model], meta = M.anims[anim], L = M.looks[level - 1];
      const t = meta.once ? frame / Math.max(1, meta.frames - 1) : frame / meta.frames;
      // « ko » = la pose de mort, sans le sang
      const P = M.pose(anim === 'ko' ? 'die' : anim, t);
      if (anim === 'ko') P.blood = 0;
      P.V = variant;
      s = cropped(renderModel(M.parts(P, L), {
        w: SPRITE.W, h: SPRITE.H, ox: SPRITE.AX, oy: SPRITE.AY, facing: dirFacing(dir), scale: L.scale * SIZES[size].scale,
      }));
    }
    this.map.set(key, s);
    if (this.map.size > MAX_CACHED) this.map.delete(this.map.keys().next().value);
    return s;
  }

  // Cuisson à l'avance, par petits morceaux pour ne pas figer l'écran.
  prewarm(types, levels = [1], anims = ['idle', 'walk', 'attack']) {
    const jobs = [];
    for (const type of types) {
      for (const level of levels) {
        for (const anim of anims) {
          const meta = MODELS[type.model].anims[anim];
          for (let d = 0; d < 8; d++) for (let f = 0; f < meta.frames; f++) jobs.push([type, level, anim, d, f]);
        }
      }
    }
    jobs.reverse();
    const step = () => {
      const end = performance.now() + 6;
      while (jobs.length && performance.now() < end) this.get(...jobs.pop());
      if (jobs.length) setTimeout(step, 0);
    };
    step();
  }

  icon(type, level = 1) {
    const key = `${type.id}|${level}`;
    let url = this.icons.get(key);
    if (!url) {
      url = cropToContent(this.get(type, level, 'idle', 2, 0).img).toDataURL();
      this.icons.set(key, url);
    }
    return url;
  }
}
