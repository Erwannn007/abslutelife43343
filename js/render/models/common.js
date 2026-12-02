// Briques communes aux modèles d'humains (charte BRAINLESS) : rampes, poses, sang, chute.
import { ramp, hash } from '../raster.js';

export const C = {
  SKIN: ramp('#7a4632', '#b5714f', '#e0a27a', '#f6c9a0'),
  STEEL: ramp('#353b48', '#626b7c', '#9aa3b4', '#dfe5ee'),
  IRON: ramp('#2a2e36', '#474d58', '#6c7380', '#9aa1ae'),      // maille terne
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
  BLOODGLOW: ramp('#7a0a14', '#d02030', '#ff5050', '#ffc8c8'), // lame démoniaque
  BLACKSTEEL: ramp('#121219', '#262732', '#424455', '#6c7084'), // acier noirci
  PEARL: ramp('#8a8e9e', '#c0c4d0', '#e6e9f0', '#ffffff'),     // laque blanche
  PURPLE: ramp('#1e0e2e', '#3a1a54', '#5c2c80', '#8650ae'),
  BONE: ramp('#6e6450', '#a89a7c', '#d8ccb0', '#f6eedc'),
  EMBER: [[255, 220, 90], [255, 220, 90], [255, 240, 160], [255, 255, 220]],  // yeux qui brillent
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
  hurt: { frames: 2, fps: 8, once: true },
  die: { frames: 4, fps: 10, once: true },
};
