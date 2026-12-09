import { bakeFlat, flatAnim, FLAT_ANIMS, FW, FH, AX, AY } from './flatArt.js';
import { bakeChibi, CW, CH, CAX, CAY, CS } from './chibiArt.js';
import { animMeta } from '../sprites/SpriteCache.js';
import { hex } from '../raster.js';
import { FACTIONS } from '../../entities/factions.js';
import { MODELS } from '../models/index.js';

// Sprites plats (style simulateur de dieu) : une vue de profil, retournée en miroir quand
// l'être va vers la gauche. Une bande par apparence × animation (images vers la droite puis
// vers la gauche) ; renvoie des sprites au format de drawSprite.
// Cache borné (LRU) : la mémoire des bandes oubliées est rendue (width = height = 0).
// Deux styles passent par ici : plats (flatArt.js, un pixel de dessin = un pixel de jeu, êtres
// minuscules devant les cases) et chibis (chibiArt.js, petite grille agrandie ×CS).
export const FLAT_STYLE = { bake: bakeFlat, W: FW, H: FH, AX, AY, S: 1, tag: 'F' };
export const CHIBI_STYLE = { bake: bakeChibi, W: CW, H: CH, AX: CAX, AY: CAY, S: CS, tag: 'C' };
const MAX = 420;        // bandes gardées au plus
const banners = new Map();
const rgbBanner = (b) => { let r = banners.get(b); if (!r) banners.set(b, (r = b.map(hex))); return r; };

// Description de l'apparence d'un individu (tout ce qui se voit) : bête ou personne.
export function flatDescOf(u) {
  if (u.species) {
    const look = u.gfx.look, coats = MODELS[u.species].coats || 1;
    const d = { kind: 'animal', species: u.species, coat: look.coat, coatIdx: u.coat % coats, young: !!look.young, male: !!look.male, tame: !!look.tame };
    d.key = `A|${u.gfx.key}`;
    return d;
  }
  // bande errante : ses couleurs (une compagnie louée porte celles de son employeur)
  const k = u.band ? u.band.hire || u.band : u.home && !u.home.dead ? u.home.kingdom : null;
  const ban = k && k.banner ? k.banner : (FACTIONS[u.faction] || FACTIONS.kingdom).banner;
  const v = u.variant || {}, tier = Math.min(4, Math.ceil(u.level / 2));
  const d = {
    kind: 'unit', type: u.type.id, role: u.role, tier, level: u.level, job: u.job, fem: !!v.fem, age: u.ageGroup,
    crown: !!v.crown, load: u.load || null, banner: rgbBanner(ban), seed: u.civSeed || 0, culture: u.type.civ ? u.type.civ.culture : null,
    mount: u.mount && u.mount.gfx ? u.mount.gfx.look.coat : null, queen: !!u.queen,
  };
  const mk = u.mount ? 'H' + (u.mount.coat % (MODELS.horse.coats || 1)) : u.queen ? 'Q' : '';
  d.key = `${mk}U|${d.type}|${d.role}|${u.role === 'soldier' ? 'L' + u.level : d.job + '|' + (d.fem ? 'f' : 'm') + '|' + d.age + '|' + (d.seed % 4)}|${d.crown ? 'K' : ''}|${d.load || ''}|${ban[2]}`;
  return d;
}

// Description d'un portrait de la barre d'outils : soldat d'un niveau, ou villageois (level = 0).
export function flatTypeDesc(type, level) {
  return {
    kind: 'unit', type: type.id, role: level ? 'soldier' : 'civilian', tier: 1, level: level || 1, job: level ? null : 'farmer', fem: false, age: 'adult',
    crown: false, load: null, banner: rgbBanner((FACTIONS[type.faction] || FACTIONS.kingdom).banner), seed: 0, culture: type.civ ? type.civ.culture : null,
  };
}

// Portrait agrandi (×Z, sans lissage) d'une image plate au repos, rogné à son contenu.
export function flatIconCanvas(d, Z = 3, st = FLAT_STYLE) {
  if (st.S > 1) Z = Math.max(1, Math.round((Z * 2) / 3)); // chibis : grille plus grossière
  const fr = st.bake(d, 'idle')[0], FW = st.W, FH = st.H;
  let x0 = FW, y0 = FH, x1 = -1, y1 = -1;
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (fr.data[(y * FW + x) * 4 + 3]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, c = document.createElement('canvas');
  c.width = w * Z; c.height = h * Z;
  const ctx = c.getContext('2d'), img = ctx.createImageData(c.width, c.height), o = img.data;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const s = ((y0 + ((y / Z) | 0)) * FW + x0 + ((x / Z) | 0)) * 4, p = (y * c.width + x) * 4;
    o[p] = fr.data[s]; o[p + 1] = fr.data[s + 1]; o[p + 2] = fr.data[s + 2]; o[p + 3] = fr.data[s + 3];
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export class FlatSprites {
  constructor(style = FLAT_STYLE) {
    this.style = style;
    this.strips = new Map(); // clé apparence|anim → { canvas, spr: [droite…, gauche…] }
  }

  descOf(u) { return flatDescOf(u); }

  strip(d, anim) {
    const key = `${d.key}|${anim}`;
    let st = this.strips.get(key);
    if (st) { this.strips.delete(key); this.strips.set(key, st); return st; }
    const { W: FW, H: FH, AX, AY, S } = this.style;
    const frames = this.style.bake(d, anim), F = frames.length, w = FW * S, h = FH * S;
    const c = document.createElement('canvas');
    c.width = w * F * 2; c.height = h;
    const ctx = c.getContext('2d'), img = ctx.createImageData(c.width, h), o = img.data;
    frames.forEach((fr, i) => {
      for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
        const s = (y * FW + x) * 4;
        if (!fr.data[s + 3]) continue;
        for (const [base, xx] of [[i * w, x], [(F + i) * w, FW - 1 - x]]) {
          for (let j = 0; j < S; j++) for (let k = 0; k < S; k++) {
            const p = ((y * S + j) * c.width + base + xx * S + k) * 4;
            o[p] = fr.data[s]; o[p + 1] = fr.data[s + 1]; o[p + 2] = fr.data[s + 2]; o[p + 3] = fr.data[s + 3]; // chibis : ombre translucide
          }
        }
      }
    });
    ctx.putImageData(img, 0, 0);
    const spr = [];
    for (let i = 0; i < F * 2; i++) {
      const left = i >= F;
      spr.push({ img: c, sx: i * w, sy: 0, w, h, ox: (left ? FW - AX : AX) * S, oy: (AY + 1) * S });
    }
    // hauteur du sprite au-dessus des pieds (barres de vie, toucher)
    let top = AY;
    const f0 = frames[0];
    for (let y = 0; y < FH && top === AY; y++) for (let x = 0; x < FW; x++) if (f0.data[(y * FW + x) * 4 + 3]) { top = y; break; }
    st = { canvas: c, spr, F, height: (AY + 1 - top) * S };
    this.strips.set(key, st);
    if (this.strips.size > MAX) {
      const old = this.strips.keys().next().value, o2 = this.strips.get(old);
      this.strips.delete(old);
      o2.canvas.width = o2.canvas.height = 0;
    }
    return st;
  }

  // Image à afficher pour un individu ou une bête (null : pas de sprite plat, ex. navire).
  forUnit(u) {
    if (!u.species && !u.type) return null;
    const kg = u.band ? u.band.hire || u.band : u.home && !u.home.dead ? u.home.kingdom : null;
    if (u._fG !== u.gfx || u._fV !== u.variant || u._fK !== kg || u._fL !== u.load || u._fM !== u.mount) {
      u._fD = this.descOf(u); u._fG = u.gfx; u._fV = u.variant; u._fK = kg; u._fL = u.load; u._fM = u.mount;
    }
    // vers la gauche (directions 3, 4, 5) ou la droite ; de face et de dos : on garde le côté
    const dr = u.dir;
    if (dr >= 3 && dr <= 5) u._fl = true; else if (dr === 0 || dr === 1 || dr === 7) u._fl = false;
    let anim = u.alive ? flatAnim(u.anim) : (u.anim === 'ko' ? 'ko' : 'die');
    if (u.ko && u.alive) anim = 'ko';
    const st = this.strip(u._fD, anim), A = FLAT_ANIMS[anim];
    if (anim === 'idle' || anim === 'walk') u._fH = st.height;
    let i;
    if (A.once) {
      const m = animMeta(u.gfx.model, u.anim), dur = m.frames / m.fps;
      i = Math.min(st.F - 1, Math.floor((u.animTime / dur) * st.F));
      if (!u.alive || u.ko) i = Math.min(st.F - 1, Math.floor(u.animTime * A.fps));
    } else i = Math.floor(u.animTime * A.fps) % st.F;
    return st.spr[(u._fl ? st.F : 0) + Math.max(0, i)];
  }

  release() {
    for (const st of this.strips.values()) st.canvas.width = st.canvas.height = 0;
    this.strips.clear();
  }
}
