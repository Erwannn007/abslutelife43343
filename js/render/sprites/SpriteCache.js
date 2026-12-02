import { renderModel } from '../raster.js';
import { MODELS } from '../models/index.js';
import { dirFacing } from '../iso.js';
import { silhouette, cropToContent } from '../pixel.js';

// Cadre de cuisson d'un humain (comme BRAINLESS : 64x62, origine au sol en 32,50).
export const SPRITE = { W: 64, H: 62, AX: 32, AY: 50 };
export const HEAD_HEIGHT = 30;

export function animMeta(type, anim) { return MODELS[type.model].anims[anim]; }

// Image à afficher pour un temps d'animation donné.
export function frameAt(meta, time) {
  const i = Math.floor(time * meta.fps);
  if (meta.once) return { index: Math.min(meta.frames - 1, i), done: i >= meta.frames };
  return { index: i % meta.frames, done: false };
}

// Cuit les sprites à la demande (8 directions x images) et les garde en mémoire.
export class SpriteCache {
  constructor() {
    this.map = new Map();
    this.icons = new Map();
  }

  get(type, anim, dir, frame, flash = false) {
    const key = `${type.id}|${anim}|${dir}|${frame}|${flash ? 1 : 0}`;
    let c = this.map.get(key);
    if (c) return c;
    if (flash) {
      c = silhouette(this.get(type, anim, dir, frame), '#ffffff');
    } else {
      const M = MODELS[type.model], meta = M.anims[anim];
      const t = meta.once ? frame / Math.max(1, meta.frames - 1) : frame / meta.frames;
      const buf = renderModel(M.parts(M.pose(anim, t)), {
        w: SPRITE.W, h: SPRITE.H, ox: SPRITE.AX, oy: SPRITE.AY, facing: dirFacing(dir), scale: M.scale,
      });
      c = document.createElement('canvas');
      c.width = buf.w;
      c.height = buf.h;
      c.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
    }
    this.map.set(key, c);
    return c;
  }

  // Cuisson à l'avance, par petits morceaux pour ne pas figer l'écran.
  prewarm(types) {
    const jobs = [];
    for (const type of types) {
      for (const [anim, meta] of Object.entries(MODELS[type.model].anims)) {
        for (let d = 0; d < 8; d++) for (let f = 0; f < meta.frames; f++) jobs.push([type, anim, d, f]);
      }
    }
    const step = () => {
      const end = performance.now() + 8;
      while (jobs.length && performance.now() < end) { const j = jobs.pop(); this.get(...j); }
      if (jobs.length) setTimeout(step, 0);
    };
    step();
  }

  icon(type) {
    let url = this.icons.get(type.id);
    if (!url) {
      url = cropToContent(this.get(type, 'idle', 2, 0)).toDataURL();
      this.icons.set(type.id, url);
    }
    return url;
  }
}
