// Briques communes aux modèles d'humains (charte BRAINLESS) : rampes, poses, sang, chute.
import { ramp, hash, add } from '../raster.js';

export const C = {
  SKIN: ramp('#7a4632', '#b5714f', '#e0a27a', '#f6c9a0'),
  STEEL: ramp('#353b48', '#626b7c', '#9aa3b4', '#dfe5ee'),
  IRON: ramp('#2a2e36', '#474d58', '#6c7380', '#9aa1ae'),      // maille terne
  RAGS: ramp('#3a3022', '#5c4c36', '#7c6a4c', '#9a8866'),      // toile de sac des esclaves
  RAGS_DARK: ramp('#2a241c', '#433829', '#5c4e3a', '#76664c'),
  SILVER: ramp('#5a6478', '#9aa6bc', '#d4dcea', '#ffffff'),    // armure de paladin
  GOLD: ramp('#6b4a10', '#b0851e', '#e0b23a', '#ffe07a'),
  GOLDARM: ramp('#5a3a0a', '#9c7218', '#d8ac34', '#fff0a0'),   // laque dorée
  BLUE: ramp('#1a2a4a', '#2a4474', '#3d62a0', '#5d88c8'),
  PLUME: ramp('#5e0c18', '#9c1628', '#d22838', '#ff5a5e'),
  SHOE: ramp('#1a100a', '#2e1c10', '#4a2e1a', '#6b4426'),
  WOOD: ramp('#3d2614', '#5e3d22', '#86593a', '#a87a52'),
  LEATHER: ramp('#2e1c10', '#4e3220', '#6e4a2e', '#8e6440'),
  CREAM: ramp('#8f8470', '#c2b8a0', '#e6dcc4', '#fbf4e2'),
  RED: ramp('#4a1018', '#7d1f2a', '#a83240', '#d0545c'),
  ROYAL: ramp('#3a0a14', '#6e1424', '#a4223a', '#d84a5e'),
  LACQ: ramp('#4a0c14', '#8a1626', '#c42838', '#ec5a5e'),
  BLACK: ramp('#0e0e16', '#1c1c2a', '#2c2c40', '#44445e'),
  INDIGO: ramp('#141a30', '#222c4e', '#34416e', '#4c5c92'),
  STRAW: ramp('#6e5420', '#a3812f', '#cfa94a', '#ead37a'),
  GLOW: ramp('#6fa8e8', '#b4d8ff', '#e6f4ff', '#ffffff'),      // lame légendaire
  BLOODGLOW: ramp('#4a0810', '#8a1020', '#d02030', '#ff6a50'), // lame démoniaque
  BLACKSTEEL: ramp('#121219', '#262732', '#424455', '#6c7084'), // acier noirci
  PEARL: ramp('#8a8e9e', '#c0c4d0', '#e6e9f0', '#ffffff'),     // laque blanche
  PURPLE: ramp('#1e0e2e', '#3a1a54', '#5c2c80', '#8650ae'),
  BONE: ramp('#6e6450', '#a89a7c', '#d8ccb0', '#f6eedc'),
  EMBER: [[255, 220, 90], [255, 220, 90], [255, 240, 160], [255, 255, 220]],  // yeux qui brillent
  REDEYE: [[255, 60, 40], [255, 60, 40], [255, 120, 80], [255, 200, 160]],
  // peaux et fourrures des nouveaux peuples
  GOBLIN: ramp('#2a3a10', '#4a6a1c', '#6f9a2c', '#9cc54a'),
  GOBLIN_PALE: ramp('#3a3e1c', '#5f6a34', '#8a965a', '#b4c084'),
  ORC: ramp('#1c2a1a', '#34502c', '#4f7440', '#6f9a58'),
  ORC_ASH: ramp('#22201e', '#3e3a36', '#5e5852', '#847c74'),
  FUR: ramp('#2a170c', '#4a2c16', '#6e4424', '#946036'),
  FUR_DARK: ramp('#120c08', '#24180e', '#3a2816', '#56402a'),
  FUR_GRIZZLY: ramp('#3a2414', '#64462a', '#8e6c44', '#b89466'),
  FUR_WHITE: ramp('#7a8494', '#b4bcc8', '#dde3ea', '#ffffff'),
  MUZZLE: ramp('#4a3420', '#7a5a3a', '#a68258', '#ccaa7c'),
  RUST: ramp('#2e1a10', '#5a3018', '#8a4a22', '#b86a34'),
  HEX: ramp('#2a0a3a', '#5a1a7a', '#9a3ac8', '#e0a0ff'),
  HAIR: ramp('#24140c', '#3e2414', '#5e3a20', '#80522e'),
  BLOOD: ramp('#3e060c', '#6e0e18', '#a01824', '#d02c36'),
  EYE: [[24, 16, 14], [24, 16, 14], [24, 16, 14], [24, 16, 14]],
};

export const TAU = Math.PI * 2;
export const lerp = (a, b, u) => a + (b - a) * u;
export const up1 = (R, s) => R[Math.min(3, s + 1)];

// Le point (normale) fait-il face au regard ?
export const front = (p, k) => p.nx * p.fc[0] + p.ny * p.fc[1] + p.nz * p.fc[2] > k;
// Hauteur relative d'un point sur une sphère (-1 bas, 1 haut), vue caméra.
export const heightOn = (p) => -p.ny * 0.866 + p.nz * 0.5;

// Interpolation de poses par clés (lissée).
export function keyed(base, keys, t) {
  const full = keys.map((k) => ({ t: k.t, p: Object.assign(base(), k.p) }));
  for (let i = 0; i < full.length - 1; i++) {
    if (t <= full[i + 1].t) {
      let u = (t - full[i].t) / (full[i + 1].t - full[i].t);
      u = Math.max(0, Math.min(1, u));
      u = u * u * (3 - 2 * u);
      const a = full[i].p, b = full[i + 1].p, out = {};
      for (const k in a) out[k] = Array.isArray(a[k]) ? a[k].map((v, j) => lerp(v, b[k][j], u)) : lerp(a[k], b[k] ?? a[k], u);
      return out;
    }
  }
  return full[full.length - 1].p;
}

// Taches de sang sur toutes les parties.
export function applyBlood(parts) {
  for (const part of parts) {
    const t0 = part.tex;
    part.tex = (p) => {
      const r = t0 ? t0(p) : p.shade;
      if (r === null) return null;
      return hash(p.x >> 1, p.y, 77) < 0.3 ? C.BLOOD[Math.min(3, Math.max(1, p.shade))] : r;
    };
  }
}

// Bascule tout le corps sur le dos (fall = 0 debout, 1 à terre).
export function applyFall(parts, fall) {
  if (!fall) return;
  const th = (fall * Math.PI) / 2, cs = Math.cos(th), sn = Math.sin(th);
  const tr = (p) => [p[0], p[1] * cs - p[2] * sn + 11 * fall, p[1] * sn + p[2] * cs + 2.4 * fall];
  for (const part of parts) { part.a = tr(part.a); if (part.b) part.b = tr(part.b); }
}

// Cape dans le dos (comme les héros de BRAINLESS), ouverte devant.
export function cape(parts, U, P, ramp, ermine = false) {
  parts.push({
    a: U([0, -3, 17.5]), b: [0, -5.4 - P.lean * 0.6, 4.5 + P.bob], r1: 2.1, r2: 3.3, ramp, group: 14,
    tex: (p) => {
      if (front(p, 0.2)) return null;
      // col d'hermine : blanc moucheté de noir
      if (ermine && p.t < 0.22) return hash(p.x, p.y, 41) < 0.12 ? C.BLACK[0] : C.CREAM[Math.min(3, p.shade + 1)];
      return p.shade;
    },
  });
}

// Soulève tout le modèle (sauts, bonds).
export function liftAll(parts, h) {
  if (!h) return;
  for (const part of parts) { part.a = [part.a[0], part.a[1], part.a[2] + h]; if (part.b) part.b = [part.b[0], part.b[1], part.b[2] + h]; }
}

// Armes génériques tenues en main. W = { kind, len, blade (rampe), metal?, orb?, spikes? }
// d = direction de l'arme (vecteur), h = main.
export function weapon(parts, h, d, W, group = 12) {
  if (!W) return;
  const dl = Math.hypot(...d) || 1, dir = d.map((v) => v / dl);
  const at = (k) => add(h, dir.map((v) => v * k));
  const pl = Math.hypot(dir[1], dir[0]) || 1, pp = [dir[1] / pl, -dir[0] / pl, 0];
  const side = (p, k) => add(p, pp.map((v) => v * k));
  const edge = (p) => (Math.abs(p.ex) < 0.3 ? 3 : p.shade);
  const B = W.blade || C.STEEL, len = W.len || 6;
  switch (W.kind) {
    case 'dagger':
      parts.push({ a: at(-1), b: at(0.6), r1: 0.45, ramp: C.LEATHER, group });
      parts.push({ a: at(0.8), r1: 0.6, ramp: W.metal || C.IRON, group });
      parts.push({ a: at(1.1), b: at(len), r1: 0.5, r2: 0.2, ramp: B, group, tex: edge });
      break;
    case 'spear':
      parts.push({ a: at(-5), b: at(len), r1: 0.42, ramp: C.WOOD, group });
      parts.push({ a: at(len), b: at(len + 2.4), r1: 0.75, r2: 0.15, ramp: B, group, tex: edge });
      break;
    case 'scimitar': {
      parts.push({ a: at(-1.2), b: at(0.6), r1: 0.45, ramp: C.LEATHER, group });
      const mid = side(at(len * 0.6), 0.6);
      parts.push({ a: at(0.9), b: mid, r1: 0.6, r2: 0.55, ramp: B, group, tex: edge });
      parts.push({ a: mid, b: side(at(len), 1.6), r1: 0.55, r2: 0.2, ramp: B, group, tex: edge });
      break;
    }
    case 'club':
      parts.push({ a: at(-1), b: at(len), r1: 0.6, r2: 1.4, ramp: C.WOOD, group, tex: (p) => (p.t > 0.5 && ((p.t * 10) | 0) % 3 === 0 ? Math.max(0, p.shade - 1) : p.shade) });
      if (W.spikes) for (let i = 0; i < 4; i++) parts.push({ a: add(at(len - 0.6 - (i % 2)), [Math.cos(i * 1.6) * 1.3, Math.sin(i * 1.6) * 1.3, 0.3]), r1: 0.45, ramp: C.BONE, group });
      break;
    case 'axe':
    case 'greataxe': {
      const big = W.kind === 'greataxe';
      parts.push({ a: at(big ? -4 : -1.5), b: at(len + 0.6), r1: big ? 0.6 : 0.5, ramp: C.WOOD, group });
      for (const sgn of big ? [1, -1] : [1]) {
        parts.push({ a: side(at(len - 0.8), 0.4 * sgn), b: side(at(len - 0.8), (big ? 3.4 : 2.6) * sgn), r1: big ? 1 : 0.8, r2: big ? 1.6 : 1.25, ramp: B, group,
          tex: (p) => (p.t > 0.82 ? 3 : p.shade) });
      }
      if (!big) parts.push({ a: side(at(len - 0.8), -0.4), b: side(at(len - 0.8), -1.4), r1: 0.6, r2: 0.25, ramp: B, group });
      break;
    }
    case 'cleaver':
      parts.push({ a: at(-1.4), b: at(0.8), r1: 0.5, ramp: C.LEATHER, group });
      parts.push({ a: side(at(1.4), 0.9), b: side(at(len), 1.2), r1: 1.5, r2: 1.7, ramp: B, group, tex: (p) => (p.ey > p.r * 0.5 ? 3 : p.shade) });
      break;
    case 'staff':
      parts.push({ a: at(-6), b: at(len), r1: 0.45, ramp: C.WOOD, group });
      parts.push({ a: at(len + 0.9), r1: 1.2, ramp: W.orb || C.BONE, group });
      break;
    // ---- outils des métiers
    case 'pickaxe':
      parts.push({ a: at(-1.5), b: at(len), r1: 0.42, ramp: C.WOOD, group });
      parts.push({ a: side(at(len), -2.6), b: side(at(len), 2.6), r1: 0.55, r2: 0.25, ramp: B, group, tex: (p) => (p.t < 0.15 || p.t > 0.85 ? 3 : p.shade) });
      break;
    case 'hoe':
      parts.push({ a: at(-2), b: at(len), r1: 0.4, ramp: C.WOOD, group });
      parts.push({ a: at(len), b: add(side(at(len), 0.3), [0, 0, -1.6]), r1: 0.7, r2: 0.5, ramp: B, group });
      break;
    case 'hammer':
      parts.push({ a: at(-0.8), b: at(len), r1: 0.4, ramp: C.WOOD, group });
      parts.push({ a: side(at(len), -1), b: side(at(len), 1), r1: 0.85, ramp: B, group });
      break;
    case 'rod': {
      parts.push({ a: at(-1), b: at(len), r1: 0.3, r2: 0.15, ramp: C.WOOD, group });
      const tip = at(len);
      parts.push({ a: tip, b: add(tip, [0, 1.2, -len * 0.9]), r1: 0.08, ramp: C.CREAM, group }); // ligne
      break;
    }
    case 'cane':
      parts.push({ a: h, b: add(h, [0.4, 0.8, -h[2] + 0.4]), r1: 0.45, ramp: C.WOOD, group });
      break;
  }
}

// Animations communes à tous les humanoïdes (les images d'impact sont dans systems/moves.js).
export const HUMAN_ANIMS = {
  idle: { frames: 4, fps: 4 },
  walk: { frames: 6, fps: 9 },
  attack: { frames: 6, fps: 12, once: true },   // coup de haut en bas
  attack2: { frames: 6, fps: 12, once: true },  // revers horizontal
  combo: { frames: 8, fps: 13, once: true },    // deux coups enchaînés
  spin: { frames: 8, fps: 16, once: true },     // attaque tournoyante
  special: { frames: 8, fps: 12, once: true },  // coups spéciaux (frappe au sol, iaijutsu…)
  charge: { frames: 6, fps: 10, once: true },   // ruée bouclier en avant
  cast: { frames: 6, fps: 8, once: true },      // lame levée au ciel (ralliement, fureur)
  cheer: { frames: 6, fps: 8, once: true },     // célébration après une victime
  hurt: { frames: 2, fps: 8, once: true },
  die: { frames: 4, fps: 10, once: true },
  ko: { frames: 4, fps: 10, once: true },       // à terre, sans sang (vaincu mais vivant)
};

// Animations des peuples sauvages : les communes + bond, lancer.
export const BEAST_ANIMS = {
  ...HUMAN_ANIMS,
  leap: { frames: 6, fps: 10, once: true },
  throw: { frames: 6, fps: 11, once: true },
};

// ---------------------------------------------------------------- travail (métiers)
// Animations de travail, communes à tous les peuples (en boucle).
export const WORK_ANIMS = {
  chop: { frames: 6, fps: 8 },    // bûcheron : grand coup de hache en diagonale
  mine: { frames: 6, fps: 8 },    // mineur : pioche levée puis abattue
  gather: { frames: 4, fps: 6 },  // cueilleur : accroupi, il cueille à deux mains
  hoe: { frames: 6, fps: 7 },     // paysan : houe qui retourne la terre
  hammer: { frames: 4, fps: 10 }, // bâtisseur : petits coups de marteau
  fish: { frames: 4, fps: 3 },    // pêcheur : canne tendue qui bouge un peu
  carry: { frames: 6, fps: 8 },   // marche chargé, la charge à deux mains
  play: { frames: 6, fps: 9 },    // enfant qui sautille
};

// Pose de travail selon la morphologie du modèle.
// R = { x: écart des mains, sh: hauteur des épaules, hip: hauteur des hanches, reach: portée avant }
// Renvoie les paramètres à fusionner dans la pose du modèle (mains, outil, buste, pieds).
export function workPose(anim, t, R, base) {
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  const both = (hR, d, extra = {}) => {
    const dl = Math.hypot(...d), dir = d.map((v) => v / dl);
    return { hR, hL: add(hR, dir.map((v) => v * -2.2)), wd: d, free: 1, ...extra };
  };
  const k = (keys) => keyed(base, keys, t);
  switch (anim) {
    case 'chop':
      return k([
        { t: 0, p: both([R.x * 0.9, 0, R.sh + 3], [0.4, -0.5, 0.77], { twist: -0.45, lean: 0 }) },
        { t: 0.45, p: both([R.x * 0.1, R.reach, R.sh - 2], [-0.7, 0.7, 0.1], { twist: 0.4, lean: 1.4 }) },
        { t: 0.65, p: both([R.x * 0.1, R.reach, R.sh - 2.5], [-0.7, 0.7, 0], { twist: 0.4, lean: 1.4 }) },
        { t: 1, p: both([R.x * 0.9, 0, R.sh + 3], [0.4, -0.5, 0.77], { twist: -0.45, lean: 0 }) },
      ]);
    case 'mine':
      return k([
        { t: 0, p: both([R.x * 0.4, 0.5, R.sh + 6], [0, -0.5, 0.86], { lean: -0.5 }) },
        { t: 0.45, p: both([R.x * 0.3, R.reach, R.hip], [0, 0.6, -0.8], { lean: 2, bob: -1 }) },
        { t: 0.65, p: both([R.x * 0.3, R.reach, R.hip - 0.5], [0, 0.6, -0.8], { lean: 2, bob: -1 }) },
        { t: 1, p: both([R.x * 0.4, 0.5, R.sh + 6], [0, -0.5, 0.86], { lean: -0.5 }) },
      ]);
    case 'hoe':
      return k([
        { t: 0, p: both([R.x * 0.5, 1, R.sh + 2], [0, 0.2, 0.98], { lean: 0.2 }) },
        { t: 0.5, p: both([R.x * 0.4, R.reach, R.hip * 0.8], [0, 0.9, -0.4], { lean: 1.8, bob: -0.8 }) },
        { t: 1, p: both([R.x * 0.5, 1, R.sh + 2], [0, 0.2, 0.98], { lean: 0.2 }) },
      ]);
    case 'gather':
      return { lean: 2.4, bob: -2.2, free: 1, hR: [R.x * 0.5, R.reach * 0.8, R.hip * 0.55 + s * 1.2], hL: [-R.x * 0.5, R.reach * 0.8, R.hip * 0.55 - s * 1.2], wd: [0.3, 0.3, 0.9] };
    case 'hammer':
      return { lean: 1.2, bob: -0.6, free: 1, hR: [R.x * 0.8, R.reach * 0.7, R.sh - 2 + Math.max(0, s) * 4], hL: [-R.x * 0.4, R.reach * 0.7, R.hip + 1], wd: [0, 0.5 - s * 0.4, -0.3 + s * 0.9] };
    case 'fish':
      return both([R.x * 0.5, R.reach * 0.7, R.sh - 1.5 + s * 0.3], [0.1, 0.8, 0.55 + s * 0.05], { lean: 0.4 });
    case 'carry':
      return {
        free: 1, lean: -0.3, bob: (1 - Math.abs(s)) * 0.6 - 0.3,
        hR: [R.x * 0.55, R.reach * 0.55, R.sh - 1], hL: [-R.x * 0.55, R.reach * 0.55, R.sh - 1],
        fL: [-R.x * 0.45, s * 2.6, Math.max(0, c) * 1.2], fR: [R.x * 0.45, -s * 2.6, Math.max(0, -c) * 1.2],
      };
    case 'play':
      return { free: 1, lift: Math.abs(s) * 2.5, hR: [R.x, 0.5, R.sh + 3 + s], hL: [-R.x, 0.5, R.sh + 3 - s], lean: 0 };
  }
  return null;
}

const LOAD_ART = {
  wood: (a) => [{ a: add(a, [-2.2, 0, 1]), b: add(a, [2.2, 0, 1.2]), r1: 0.9, ramp: C.WOOD, tex: (p) => (p.t < 0.06 || p.t > 0.94 ? 3 : p.shade) },
    { a: add(a, [-2, 0.4, 2.4]), b: add(a, [2.1, 0.3, 2.5]), r1: 0.85, ramp: C.WOOD }],
  stone: (a) => [{ a: add(a, [0, 0, 1.4]), r1: 1.6, ramp: ramp('#34373f', '#5a5f6b', '#838894', '#b1b6bf') }],
  iron: (a) => [{ a: add(a, [0, 0, 1.3]), r1: 1.4, ramp: ramp('#2e1a10', '#6e3a1e', '#a55a2e', '#d88a5a') }],
  gold: (a) => [{ a: add(a, [0, 0, 1.3]), r1: 1.3, ramp: C.GOLD }],
  food: (a) => [{ a: add(a, [0, 0, 1.2]), r1: 1.6, ramp: C.STRAW, tex: (p) => (p.nz > 0.6 && hash(p.x, p.y, 5) < 0.5 ? [200, 30, 50] : p.shade) }],
  // marchandises : ballot de toile ficelé sur un coffret
  goods: (a) => [
    { a: add(a, [0, 0, 0.6]), b: add(a, [0, 0, 1.6]), r1: 1.7, ramp: C.WOOD, tex: (p) => (Math.abs(p.t - 0.5) < 0.12 ? 3 : p.shade) },
    { a: add(a, [-0.4, 0.1, 3]), r1: 1.9, ramp: ramp('#5a3a24', '#8a6040', '#b88a5e', '#dcb88a'), tex: (p) => (Math.abs(p.x - a[0] + 0.4) < 0.35 || Math.abs(p.z - a[2] - 3) < 0.3 ? [120, 30, 30] : p.shade) },
  ],
};

// ---------------------------------------------------------------- variantes d'individu
// P.V = { fem, scars[] } : appliqué par chaque modèle avant le sang et la chute.
// Tout se repère sur la tête (partie du groupe 4 sans b) et le bras gauche (groupe 6),
// conventions communes à tous les modèles.

// Ajoute un motif par-dessus la texture existante d'une partie.
function overlay(part, fn) {
  const t0 = part.tex;
  part.tex = (p) => {
    const r = t0 ? t0(p) : p.shade;
    if (r === null) return null;
    const o = fn(p);
    return o === undefined ? r : o;
  };
}

const SCAR_INK = [20, 16, 18];

export const SCARS = {
  eyepatch(parts, head) { // œil crevé : bandeau et cache-œil
    const [x, f, z] = head.a, r = head.r1;
    overlay(head, (p) => (Math.abs(heightOn(p) - 0.14) < 0.07 ? SCAR_INK : undefined));
    parts.push({ a: [x - r * 0.36, f + r * 0.82, z + 0.15], r1: r * 0.3, ramp: [SCAR_INK, SCAR_INK, [44, 36, 40], [70, 60, 64]], group: 19 });
  },
  slash(parts, head) { // balafre en travers du visage
    overlay(head, (p) => (front(p, 0.1) && Math.abs(p.ex / p.r + (p.ey / p.r) * 0.9) < 0.08 ? [130, 28, 30] : undefined));
  },
  bandage(parts, head) { // tête bandée
    const [x, f, z] = head.a, r = head.r1;
    overlay(head, (p) => { const h = heightOn(p); return h > 0.36 && h < 0.6 ? C.CREAM[Math.max(1, p.shade)] : undefined; });
    parts.push({ a: [x + r * 0.5, f - r * 0.85, z + r * 0.5], r1: r * 0.26, ramp: C.CREAM, group: 19 });
  },
  burn(parts, head) { // brûlures sur un côté
    overlay(head, (p) => (p.ex < 0 && hash(p.x, p.y, 61) < 0.5 ? (p.shade > 1 ? [110, 52, 36] : [60, 28, 22]) : undefined));
    for (const part of parts) if (part.group === 1) overlay(part, (p) => (p.ex < -p.r * 0.3 && hash(p.x, p.y, 62) < 0.25 ? [90, 40, 28] : undefined));
  },
  ironarm(parts) { // avant-bras gauche remplacé par du fer
    const arm = parts.filter((p) => p.group === 6);
    if (arm[1]) arm[1].ramp = C.IRON;
    for (const p of arm) if (!p.b) p.ramp = C.IRON;
  },
};

export const SCAR_LABELS = { eyepatch: 'Œil crevé', slash: 'Balafre', bandage: 'Bandages', burn: 'Brûlures', ironarm: 'Bras de fer' };

function chains(parts, head) {
  const I = C.IRON, out = [];
  const link = (a, b, sag) => {
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.min(a[2], b[2]) - sag];
    out.push({ a, b: m, r1: 0.42, ramp: I, group: 21 }, { a: m, b, r1: 0.42, ramp: I, group: 21 });
  };
  const hands = parts.filter((p) => (p.group === 6 || p.group === 7) && !p.b);
  if (hands.length >= 2) {
    const a = hands[0].a, b = hands[hands.length - 1].a;
    out.push({ a, r1: hands[0].r1 * 1.05 + 0.35, ramp: I, group: 21 }, { a: b, r1: hands[0].r1 * 1.05 + 0.35, ramp: I, group: 21 });
    link(a, b, 2.2);
  }
  // chevilles : le point le plus bas de chaque jambe
  const feet = [8, 9].map((g) => {
    let best = null;
    for (const p of parts) if (p.group === g) for (const q of [p.a, p.b]) if (q && (!best || q[2] < best[2])) best = q;
    return best;
  }).filter(Boolean);
  if (feet.length === 2) {
    const [a, b] = feet.map((q) => [q[0], q[1], q[2] + 0.9]);
    out.push({ a, r1: 1.25, ramp: I, group: 21 }, { a: b, r1: 1.25, ramp: I, group: 21 });
    link(a, b, 0.6);
  }
  if (head) { // collier de fer
    const [x, f, z] = head.a, r = head.r1 * 0.72, zc = z - head.r1 * 1.02;
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
      out.push({ a: [x + Math.cos(a0) * r, f + Math.sin(a0) * r, zc], b: [x + Math.cos(a1) * r, f + Math.sin(a1) * r, zc], r1: 0.62, ramp: I, group: 21 });
    }
  }
  parts.push(...out);
}

export function applyVariant(parts, P, hair) {
  const V = P.V;
  if (!V) return;
  const head = parts.find((p) => p.group === 4 && !p.b);
  if (V.fem) {
    // silhouette plus fine
    for (const p of parts) if (p.group === 1 && p.b) { const r2 = p.r2 ?? p.r1; p.r1 *= 0.9; p.r2 = r2 * 0.86; }
    if (hair && head) { // queue de cheval qui sort à l'arrière de la tête (ou du heaume)
      const [x, f, z] = head.a, r = head.r1;
      parts.push({ a: [x, f - r * 0.6, z + r * 0.55], r1: r * 0.42, ramp: hair, group: 18 });
      parts.push({ a: [x, f - r * 0.75, z + r * 0.3], b: [x, f - r * 1.55, z - r * 1.3], r1: r * 0.38, r2: r * 0.2, ramp: hair, group: 18 });
    }
  }
  if (head) for (const s of V.scars || []) SCARS[s] && SCARS[s](parts, head);
  // souverain : couronne d'or (5 fleurons sur un bandeau) posée sur la tête ou le casque
  if (V.crown && head) {
    // posée haut sur la tête (par-dessus un éventuel casque), bandeau épais et 5 grandes pointes
    const r = head.r1 * 0.95, top = head.a[2] + head.r1 * 0.95;
    const [x, f] = head.a;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3, a2 = a + (Math.PI * 2) / 5;
      const px = x + Math.cos(a) * r, pf = f + Math.sin(a) * r;
      parts.push({ a: [px, pf, top], b: [x + Math.cos(a2) * r, f + Math.sin(a2) * r, top], r1: 1, ramp: C.GOLD, group: 19 });
      parts.push({ a: [px, pf, top], b: [x + Math.cos(a) * r * 1.08, f + Math.sin(a) * r * 1.08, top + 2.4], r1: 0.85, r2: 0.55, ramp: C.GOLD, group: 19 });
    }
    parts.push({ a: [x, f + r, top + 0.2], r1: 0.75, ramp: C.LACQ, group: 19 });
  }
  // esclave : collier, fers aux poignets et aux chevilles, reliés par des chaînes qui pendent
  if (V.chains) chains(parts, head);
  // charge portée à deux mains (bois, pierre, minerai, nourriture)
  if (V.load && LOAD_ART[V.load]) {
    const hands = parts.filter((p) => (p.group === 6 || p.group === 7) && !p.b);
    if (hands.length >= 2) {
      const a = hands[0].a, b = hands[hands.length - 1].a, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      for (const part of LOAD_ART[V.load](mid)) parts.push({ ...part, group: 20 });
    }
  }
}
