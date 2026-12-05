import { TILES } from '../world/tiles.js';
import { OBJECTS } from '../world/objects.js';
import { hex } from './raster.js';

// Miniature d'un monde (liste des sauvegardes) : vue de dessus, une case = un pixel
// (sol éclairci par le relief, arbres, bâtiments, territoires), tournée en losange iso 2:1.
// Rendue sans lissage pour rester en pixels francs. Renvoie une image PNG (data URL).
export function worldThumb(world, kingdomColorAt, W = 128) {
  const { w, h } = world;
  const top = document.createElement('canvas');
  top.width = w;
  top.height = h;
  const ctx = top.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  const tint = new Map();
  for (let i = 0; i < w * h; i++) {
    const t = TILES[world.tiles[i]], o = OBJECTS[world.objs[i]];
    let c = t.top[2];
    if (o && (o.art === 'oak' || o.art === 'pine')) c = t.top[0];
    const lv = world.levels[i];
    let r = c[0] * (0.82 + lv * 0.07), g = c[1] * (0.82 + lv * 0.07), b = c[2] * (0.82 + lv * 0.07);
    const kc = world.owner[i] ? kingdomColorAt(i) : null;
    if (kc) {
      let k = tint.get(kc);
      if (!k) tint.set(kc, (k = hex(kc)));
      const a = o && o.building ? 0.85 : 0.35;
      r += (k[0] - r) * a; g += (k[1] - g) * a; b += (k[2] - b) * a;
    } else if (o && o.building) { r = 120; g = 84; b = 52; }
    const p = i * 4;
    d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // losange : rotation de 45° puis écrasement vertical de moitié
  const out = document.createElement('canvas');
  out.width = W;
  out.height = W / 2;
  const o = out.getContext('2d');
  o.imageSmoothingEnabled = false;
  const k = W / ((w + h) * Math.SQRT1_2);
  o.translate(W / 2, 0);
  o.scale(1, 0.5);
  o.rotate(Math.PI / 4);
  o.scale(k, k);
  o.drawImage(top, 0, 0);
  const url = out.toDataURL('image/png');
  top.width = top.height = out.width = out.height = 0; // mémoire rendue (iPhone)
  return url;
}
