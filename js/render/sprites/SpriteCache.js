import { renderModel } from '../raster.js';
import { MODELS } from '../models/index.js';
import { dirFacing } from '../iso.js';
import { cropToContent } from '../pixel.js';
import { SIZES } from '../../entities/personality.js';
import { prefs } from '../../core/prefs.js';
import { flatDescOf, flatTypeDesc, flatIconCanvas, FLAT_STYLE, CHIBI_STYLE } from '../flat/FlatSprites.js';
const iconStyle = () => (prefs.flat && prefs.chibi ? CHIBI_STYLE : FLAT_STYLE);

// Cadre de cuisson d'un humain (large pour les colosses de haut niveau ; rogné ensuite).
export const SPRITE = { W: 112, H: 112, AX: 56, AY: 90 };
export const HEAD_HEIGHT = 30;

// ---- « apparence » d'un individu : quel modèle, quel équipement, quelle échelle.
// gfx = { model, look, key, scale }

export function soldierGfx(type, level, size = 'normal') {
  const look = MODELS[type.model].looks[level - 1];
  return { model: type.model, look, key: `${type.id}|L${level}|${size}`, scale: look.scale * SIZES[size].scale };
}

const CIV_LOOKS = new Map();
// who = { sex, age, job, seed (0..3 : quelques variantes de couleurs), culture }
export function civGfx(type, who, size = 'normal') {
  const civ = type.civ, key = `${type.id}|C|${who.job}|${who.sex}|${who.age}|${who.seed}|${size}${who.slave ? '|S' : ''}`;
  let look = CIV_LOOKS.get(key);
  if (!look) {
    const M = MODELS[civ.model];
    look = M.civLook({ ...who, culture: civ.culture });
    if (who.slave && M.slaveLook) look = M.slaveLook({ ...look }); // haillons
    CIV_LOOKS.set(key, look);
  }
  return { model: civ.model, look, key, scale: look.scale * SIZES[size].scale };
}

// Hauteur du haut de la tête au-dessus des pieds, en pixels (barres de vie, toucher).
export function headHeightOf(u) {
  if ((prefs.flat || (u.type && u.type.flatOnly)) && u._fH) return u._fH; // sprites plats (render/flat/)
  return Math.round((MODELS[u.gfx.model].headHeight || HEAD_HEIGHT) * u.gfx.scale) + (u.mount ? 9 : 0);
}
export function scaleOf(u) { return u.gfx.scale; }

export function animMeta(model, anim) {
  const A = MODELS[model].anims;
  return A[anim] || A.idle;
}

// Image à afficher pour un temps d'animation donné.
export function frameAt(meta, time) {
  const i = Math.floor(time * meta.fps);
  if (meta.once) return { index: Math.min(meta.frames - 1, i), done: i >= meta.frames };
  return { index: i % meta.frames, done: false };
}

// ---- Atlas : les sprites cuits sont rangés côte à côte dans quelques grandes pages
// (1024×1024) au lieu d'un petit canvas chacun. Sur iPhone c'est bien moins d'objets, de
// textures GPU et de mémoire perdue ; on garde ainsi ~3 fois plus d'images pour le même prix.
// Quand toutes les pages sont pleines, on vide la page utilisée il y a le plus longtemps
// (ses images seront recuites si on en a encore besoin) et sa mémoire est réutilisée.
const PAGE = 1024;
const MAX_PAGES = 8;            // 8 × 4 Mo de pixels au plus
const BAKE_BUDGET = 3;          // ms de cuisson par image affichée (au-delà : image voisine déjà cuite)
const PAD = 1;

class Page {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = PAGE;
    this.canvas.height = PAGE;
    this.ctx = this.canvas.getContext('2d');
    this.reset();
  }

  reset() {
    this.x = 0; this.y = 0; this.rowH = 0;
    this.sprites = [];
    this.used = 0;
  }

  // place un rectangle w×h (rangées successives) ; null si la page est pleine
  alloc(w, h) {
    if (this.x + w + PAD > PAGE) { this.x = 0; this.y += this.rowH + PAD; this.rowH = 0; }
    if (this.y + h + PAD > PAGE || w + PAD > PAGE) return null;
    const r = { x: this.x, y: this.y };
    this.x += w + PAD;
    if (h > this.rowH) this.rowH = h;
    return r;
  }
}

// Boîte englobante des pixels opaques d'un rendu.
function bounds(buf) {
  const { w, h, data } = buf;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4 + 3;
    for (let x = 0; x < w; x++) {
      if (data[row + x * 4]) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { x0: 0, y0: 0, w: 1, h: 1 };
  return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Un sprite isolé dans son propre canvas (portraits de l'interface).
export function spriteCanvas(s) {
  const c = document.createElement('canvas');
  c.width = s.w;
  c.height = s.h;
  c.getContext('2d').drawImage(s.img, s.sx, s.sy, s.w, s.h, 0, 0, s.w, s.h);
  return c;
}

// Dessine un sprite d'atlas ; flash = silhouette blanche (coup reçu), via un petit canvas de travail.
let flashCanvas = null;
export function drawSprite(b, s, x, y, flash = false) {
  if (!flash) { b.drawImage(s.img, s.sx, s.sy, s.w, s.h, x, y, s.w, s.h); return; }
  if (!flashCanvas) flashCanvas = document.createElement('canvas');
  const c = flashCanvas;
  if (c.width < s.w || c.height < s.h) { c.width = Math.max(c.width, s.w); c.height = Math.max(c.height, s.h); }
  const ctx = c.getContext('2d');
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(s.img, s.sx, s.sy, s.w, s.h, 0, 0, s.w, s.h);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, s.w, s.h);
  ctx.globalCompositeOperation = 'source-over';
  b.drawImage(c, 0, 0, s.w, s.h, x, y, s.w, s.h);
}

// Cuit les sprites à la demande (apparence x animation x 8 directions x images) et les garde
// en atlas. Rangement sans chaîne de caractères pendant le jeu : apparence (gfx + variante)
// → animation → tableau [direction × image].
export class SpriteCache {
  constructor() {
    this.looks = new Map(); // `${gfx.key}|${variant.key}` -> { gfx, vk, anims: {}, dirs: [] }
    this.modelDir = new Map(); // modèle + direction -> dernière image cuite (repli d'urgence)
    this.icons = new Map();
    this.pages = [];
    this.tick = 1;          // numéro de l'image affichée (récence des pages)
    this.spent = 0;         // ms de cuisson pendant cette image
    this.bakes = 0;
    this.count = 0;         // images en mémoire
  }

  // À appeler une fois par image affichée.
  frame() { this.tick++; this.spent = 0; }

  look(gfx, variant) {
    const vk = variant ? variant.key : '', key = `${gfx.key}|${vk}`;
    let L = this.looks.get(key);
    if (!L) { L = { gfx, vk, variant, base: vk ? null : undefined, anims: {}, dirs: [] }; this.looks.set(key, L); }
    return L;
  }

  // Image d'un individu ; l'apparence est mémorisée sur lui tant qu'elle ne change pas.
  forUnit(u) {
    if (u._lkG !== u.gfx || u._lkV !== u.variant) { u._lk = this.look(u.gfx, u.variant); u._lkG = u.gfx; u._lkV = u.variant; }
    return this.fromLook(u._lk, u.anim, u.dir, u.frame, true);
  }

  // variant = { fem, scars[], load, key } : ce qui est propre à l'individu (sexe, cicatrices, charge).
  get(gfx, anim, dir, frame, flash = false, variant = null, allowApprox = false) {
    return this.fromLook(this.look(gfx, variant), anim, dir, frame, allowApprox);
  }

  // allowApprox : budget de cuisson épuisé pour cette image → une image voisine déjà prête.
  fromLook(L, anim, dir, frame, allowApprox) {
    const gfx = L.gfx, meta = animMeta(gfx.model, anim), F = meta.frames;
    let A = L.anims[anim];
    if (!A) A = L.anims[anim] = new Array(8 * F);
    const i = dir * F + frame;
    let s = A[i];
    if (s) { s.page.used = this.tick; return s; }
    if (allowApprox && this.spent > BAKE_BUDGET) {
      // une autre image de la même animation, la pose de repos, ou la dernière pose cuite
      // dans cette direction (au besoin sans les détails de la variante)
      let o = null;
      for (let f = 0; f < F && !o; f++) o = A[dir * F + f];
      if (!o && L.anims.idle) o = L.anims.idle[dir * animMeta(gfx.model, 'idle').frames];
      if (!o) o = L.dirs[dir];
      if (!o && L.vk) { if (L.base === null) L.base = this.looks.get(`${gfx.key}|`) || false; if (L.base) o = L.base.dirs[dir]; }
      for (let d = 1; d < 8 && !o; d++) o = L.dirs[(dir + d) & 7];
      // apparence toute neuve : on lui accorde quand même un peu de cuisson, puis, en pleine
      // ruée (début d'une grande bataille), une pose du même modèle le temps de cuire la sienne
      if (!o && this.spent > BAKE_BUDGET * 3) o = this.modelDir.get(gfx.model + dir);
      if (o) { o.page.used = this.tick; return o; }
    }
    const t0 = performance.now();
    const M = MODELS[gfx.model];
    const t = meta.once ? frame / Math.max(1, F - 1) : frame / F;
    // « ko » = la pose de mort, sans le sang
    const P = M.pose(anim === 'ko' ? 'die' : anim, t);
    if (anim === 'ko') P.blood = 0;
    P.V = L.vk ? this.variantOf(L) : null;
    const buf = renderModel(M.parts(P, gfx.look), {
      w: SPRITE.W, h: SPRITE.H, ox: SPRITE.AX, oy: SPRITE.AY, facing: dirFacing(dir), scale: gfx.scale,
    });
    s = this.store(buf);
    s.slot = A;
    s.at = i;
    s.L = L;
    s.dir = dir;
    A[i] = s;
    L.dirs[dir] = s;
    this.modelDir.set(gfx.model + dir, s);
    this.spent += performance.now() - t0;
    this.bakes++;
    this.count++;
    return s;
  }

  // La variante d'une apparence (gardée avec elle la première fois qu'on la voit).
  variantOf(L) { return L.variant; }

  // Range un rendu (rogné) dans une page de l'atlas.
  store(buf) {
    const bb = bounds(buf);
    let page = null, r = null;
    const cur = this.pages[this.pages.length - 1];
    if (cur) { r = cur.alloc(bb.w, bb.h); if (r) page = cur; }
    if (!page) {
      // une page neuve, ou bien on vide la plus ancienne
      if (this.pages.length < MAX_PAGES) page = new Page();
      else {
        let oldest = this.pages[0];
        for (const p of this.pages) if (p.used < oldest.used) oldest = p;
        page = oldest;
        for (const sp of page.sprites) {
          sp.dead = true;
          if (sp.slot[sp.at] === sp) sp.slot[sp.at] = undefined;
          if (sp.L.dirs[sp.dir] === sp) sp.L.dirs[sp.dir] = undefined;
          if (this.modelDir.get(sp.L.gfx.model + sp.dir) === sp) this.modelDir.delete(sp.L.gfx.model + sp.dir);
          this.count--;
        }
        page.ctx.clearRect(0, 0, PAGE, PAGE);
        page.reset();
        this.pages.splice(this.pages.indexOf(page), 1);
      }
      this.pages.push(page); // la page qu'on remplit est toujours la dernière
      r = page.alloc(bb.w, bb.h);
    }
    // seulement le rectangle rogné (bien moins de pixels à envoyer à la page)
    const img = new ImageData(bb.w, bb.h), src = buf.data, dst = img.data;
    for (let y = 0; y < bb.h; y++) {
      const o = ((bb.y0 + y) * buf.w + bb.x0) * 4;
      dst.set(src.subarray(o, o + bb.w * 4), y * bb.w * 4);
    }
    page.ctx.putImageData(img, r.x, r.y);
    const s = { img: page.canvas, page, sx: r.x, sy: r.y, w: bb.w, h: bb.h, ox: SPRITE.AX - bb.x0, oy: SPRITE.AY - bb.y0, dead: false };
    page.sprites.push(s);
    page.used = this.tick;
    return s;
  }

  // Cuisson à l'avance, par petits morceaux pour ne pas figer l'écran.
  prewarm(types, levels = [1], anims = ['idle', 'walk', 'attack']) {
    const jobs = [];
    for (const type of types) {
      for (const level of levels) {
        const gfx = soldierGfx(type, level);
        for (const anim of anims) {
          const meta = animMeta(gfx.model, anim);
          for (let d = 0; d < 8; d++) for (let f = 0; f < meta.frames; f++) jobs.push([gfx, anim, d, f]);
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

  // Portrait d'un animal (outil de la barre), vu de trois quarts.
  animalIcon(species) {
    const key = `a|${species}`;
    let url = this.icons.get(key);
    if (!url) {
      const look = MODELS[species].animalLook({ coat: 0, male: true, seed: 1 });
      url = cropToContent(spriteCanvas(this.get({ model: species, look, key: `icon|${species}`, scale: look.scale }, 'idle', 1, 0))).toDataURL();
      this.icons.set(key, url);
    }
    return url;
  }

  // Portrait : soldat d'un niveau, ou villageois (level = 0).
  icon(type, level = 1) {
    const flat = prefs.flat || type.flatOnly, key = `${type.id}|${level}${flat ? '|' + iconStyle().tag : ''}`;
    let url = this.icons.get(key);
    if (!url && flat) { url = flatIconCanvas(flatTypeDesc(type, level), 3, iconStyle()).toDataURL(); this.icons.set(key, url); }
    if (!url) {
      const gfx = level ? soldierGfx(type, level) : civGfx(type, { sex: 'male', age: 'adult', job: 'farmer', seed: 0 });
      url = cropToContent(spriteCanvas(this.get(gfx, 'idle', 2, 0))).toDataURL();
      this.icons.set(key, url);
    }
    return url;
  }

  iconOf(u) {
    if (prefs.flat || (u.type && u.type.flatOnly)) {
      const d = flatDescOf(u), key = `${iconStyle().tag}|${d.key}`;
      let url = this.icons.get(key);
      if (!url) {
        url = flatIconCanvas(d, 3, iconStyle()).toDataURL();
        if (this.icons.size > 300) this.icons.clear();
        this.icons.set(key, url);
      }
      return url;
    }
    const key = `u|${u.gfx.key}|${u.variant ? u.variant.key : ''}`;
    let url = this.icons.get(key);
    if (!url) {
      url = cropToContent(spriteCanvas(this.get(u.gfx, 'idle', 2, 0, false, u.variant))).toDataURL();
      if (this.icons.size > 300) this.icons.clear(); // portraits : on n'en garde pas indéfiniment
      this.icons.set(key, url);
    }
    return url;
  }
}
