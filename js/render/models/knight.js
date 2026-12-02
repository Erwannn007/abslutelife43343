// Chevalier : le modèle de BRAINLESS (people.js), décliné en 5 niveaux d'équipement.
import { rotZ, add, ik } from '../raster.js';
import { C, TAU, up1, front, heightOn, keyed, applyBlood, applyFall, cape, HUMAN_ANIMS, applyVariant } from './common.js';

// Apparence par niveau (1 → 5).
export const LOOKS = [
  { // 1 Écuyer : maille terne, tabard de cuir, chapel de fer, rondache en bois
    scale: 0.96, armor: C.IRON, tabard: C.LEATHER, cross: false, helm: 'kettle', plume: 0,
    shield: { ramp: C.WOOD, rim: C.IRON, boss: C.IRON }, blade: C.STEEL, blen: 9,
  },
  { // 2 Homme d'armes : acier, tabard bleu uni, heaume
    scale: 1, armor: C.STEEL, tabard: C.BLUE, cross: false, helm: 'great', plume: 0,
    shield: { ramp: C.BLUE, rim: C.STEEL, boss: C.STEEL }, blade: C.STEEL, blen: 10,
  },
  { // 3 Chevalier : croix dorée, plumet rouge
    scale: 1.05, armor: C.STEEL, tabard: C.BLUE, cross: true, helm: 'great', plume: 1,
    shield: { ramp: C.BLUE, rim: C.GOLD, boss: C.GOLD }, blade: C.STEEL, blen: 10.5,
  },
  { // 4 Chevalier d'élite : liserés dorés, cape bleue, grand plumet
    scale: 1.08, armor: C.STEEL, tabard: C.BLUE, cross: true, helm: 'great', plume: 1.4, trims: true, cape: C.BLUE,
    shield: { ramp: C.BLUE, rim: C.GOLD, boss: C.GOLD }, blade: C.STEEL, blen: 11.5,
  },
  { // 5 Paladin : armure d'argent et d'or, heaume couronné, cape pourpre, lame bénie
    scale: 1.13, armor: C.SILVER, tabard: C.BLUE, cross: true, helm: 'crown', plume: 1.6, trims: true, cape: C.ROYAL,
    shield: { ramp: C.SILVER, rim: C.GOLD, boss: C.GOLD, cross: true }, blade: C.GLOW, blen: 12.5,
  },
  { // 6 Seigneur de guerre : acier noirci liseré d'or, heaume à cornes, tabard pourpre, cape noire
    scale: 1.16, armor: C.BLACKSTEEL, tabard: C.ROYAL, cross: true, helm: 'horned', plume: 0, trims: true, cape: C.BLACK,
    shield: { ramp: C.BLACKSTEEL, rim: C.GOLD, boss: C.GOLD, cross: true }, blade: C.STEEL, blen: 13,
  },
  { // 7 Champion royal : armure d'or, heaume ailé, lame bénie
    scale: 1.19, armor: C.GOLDARM, tabard: C.BLUE, cross: true, helm: 'winged', plume: 0, trims: true, trimRamp: C.SILVER, cape: C.BLUE,
    shield: { ramp: C.GOLDARM, rim: C.SILVER, boss: C.SILVER, cross: true }, blade: C.GLOW, blen: 13.5,
  },
  { // 8 Roi légendaire : argent et or, grande couronne, auréole, manteau d'hermine
    scale: 1.24, armor: C.SILVER, tabard: C.CREAM, cross: true, helm: 'crown', bigCrown: true, halo: true, plume: 1.8, trims: true, cape: C.ROYAL, ermine: true,
    shield: { ramp: C.SILVER, rim: C.GOLD, boss: C.GOLD, cross: true }, blade: C.GLOW, blen: 14.5,
  },
];

function basePose() {
  return {
    fL: [-1.9, 0, 0], fR: [1.9, 0, 0], hL: [-3.4, 3.4, 11], hR: [3.8, 3, 9.5],
    bob: 0, lean: 0, twist: 0, fall: 0, blood: 0, sword: [0.15, 0.55, 0.82],
  };
}

const STEP = { fL: [-1.9, 2.5, 0], fR: [1.9, -2, 0] };
const WINDUP = { hR: [2.5, -1, 21.5], hL: [-3.6, 2.6, 12], sword: [0, -0.55, 0.84], twist: -0.3, lean: -0.4, fR: [1.9, -1.5, 0] };
const STRIKE = { hR: [1.5, 6.5, 11], hL: [-4, 1.5, 10], sword: [0, 0.85, -0.5], twist: 0.35, lean: 1.6, ...STEP };

function pose(anim, t) {
  const p = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  const g = basePose();
  switch (anim) {
    case 'idle':
      p.bob = s * 0.25; p.hR[2] += s * 0.25; p.hL[2] += s * 0.25;
      return p;
    case 'walk':
      p.fL = [-1.9, s * 3, Math.max(0, c) * 1.3];
      p.fR = [1.9, -s * 3, Math.max(0, -c) * 1.3];
      p.bob = (1 - Math.abs(s)) * 0.6 - 0.3;
      p.twist = s * 0.12; p.lean = 0.4; p.hR[2] += s * 0.4; p.sword = [0.2, 0.75, 0.62];
      return p;
    case 'attack':
      return keyed(basePose, [
        { t: 0, p: g }, { t: 0.35, p: WINDUP }, { t: 0.55, p: STRIKE },
        { t: 0.75, p: { ...STRIKE, hR: [2, 6, 10], sword: [0.2, 0.8, -0.55], twist: 0.3, lean: 1.4 } }, { t: 1, p: g },
      ], t);
    case 'attack2': // revers horizontal
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { hR: [5.5, -0.5, 15], sword: [0.85, -0.45, 0.3], twist: -0.55, lean: -0.2 } },
        { t: 0.6, p: { hR: [-1.5, 6, 12], hL: [-4, 1, 11], sword: [-0.85, 0.5, 0.1], twist: 0.6, lean: 1.4, ...STEP } },
        { t: 0.8, p: { hR: [-2.5, 5, 11], hL: [-4, 1, 11], sword: [-0.9, 0.2, -0.1], twist: 0.65, lean: 1.2, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'combo': // de haut en bas, puis revers de gauche à droite
      return keyed(basePose, [
        { t: 0, p: g }, { t: 0.2, p: WINDUP }, { t: 0.43, p: STRIKE },
        { t: 0.57, p: { hR: [-1, 5, 15], sword: [-0.6, 0.3, 0.7], twist: 0.45, lean: 1, ...STEP } },
        { t: 0.71, p: { hR: [5, 6, 12], sword: [0.85, 0.5, 0.1], twist: -0.45, lean: 1.5, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'spin': // tour complet, lame tendue
      Object.assign(p, { twist: t * TAU, hR: [5.4, 1.5, 12.5], hL: [-4, 1, 12], sword: [0.95, 0.25, 0.08], bob: -0.8, lean: 0.6, fL: [-2.6, 0.5, 0], fR: [2.6, -0.5, 0] });
      return p;
    case 'special': // Frappe divine : bond, épée à deux mains abattue au sol
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.28, p: { hR: [1, 0.5, 25], hL: [-1, 0.5, 24], sword: [0, -0.3, 0.95], lean: -0.8, bob: 2.5, fL: [-1.9, 0, 2.5], fR: [1.9, 0, 2.5] } },
        { t: 0.57, p: { hR: [1, 7.5, 4.5], hL: [-1.5, 6, 5.5], sword: [0, 0.55, -0.83], lean: 3.2, bob: -2.4, fL: [-2.2, 2.5, 0], fR: [2.2, -2, 0] } },
        { t: 0.8, p: { hR: [1, 7.5, 4.5], hL: [-1.5, 6, 5.5], sword: [0, 0.55, -0.83], lean: 3, bob: -2.2, fL: [-2.2, 2.5, 0], fR: [2.2, -2, 0] } },
        { t: 1, p: g },
      ], t);
    case 'charge': // ruée, bouclier en avant
      Object.assign(p, {
        lean: 3, bob: -0.5, twist: -0.2, hL: [-0.5, 6.5, 13], hR: [4.5, -2, 12], sword: [0.3, -0.6, 0.75],
        fL: [-1.9, s * 4.2, Math.max(0, c) * 2.2], fR: [1.9, -s * 4.2, Math.max(0, -c) * 2.2],
      });
      return p;
    case 'cast': { // épée levée au ciel
      const up = { hR: [1, 2, 26], hL: [-2, 2, 22], sword: [0, 0.15, 0.99], bob: 0.6, lean: -0.6 };
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.4, p: up }, { t: 0.75, p: up }, { t: 1, p: g }], t);
    }
    case 'cheer':
      return pose('cast', t);
    case 'hurt':
      Object.assign(p, { lean: -1.6, bob: -0.4, hR: [5, -0.5, 14], hL: [-4.6, 1, 13], sword: [0.6, 0, 0.8], fL: [-2.2, 1.5, 0], fR: [2.2, -1, 0] });
      return p;
    case 'die':
      Object.assign(p, { fall: t, blood: t > 0.5 ? 1 : 0, hL: [-6.5, 1.5, 11], hR: [6.5, 0, 12], fL: [-2.6, 0, 0], fR: [2.4, 1, 0], sword: [0.9, 0.2, 0.3] });
      return p;
  }
  return p;
}

function parts(P, L) {
  const parts = [];
  const hipZ = 11 + P.bob, lean = P.lean;
  const U = (p) => { const r = rotZ(p, P.twist); return [r[0], r[1] + lean * Math.max(0, r[2] - 11) / 9, r[2] + P.bob]; };
  const A = L.armor;
  // liserés dorés aux extrémités des pièces d'armure
  const TR = L.trimRamp || C.GOLD;
  const trim = L.trims ? (p) => (p.t < 0.12 || p.t > 0.9 ? up1(TR, p.shade) : p.shade) : undefined;

  // jambes
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 1.9, 0, hipZ];
    const ankle = [f[0], f[1], 1.2 + f[2]];
    const knee = ik(hj, ankle, 5.4, 5.2, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 1.75, r2: 1.5, ramp: A, group: g });
    parts.push({ a: knee, b: ankle, r1: 1.45, r2: 1.25, ramp: A, group: g, tex: trim || ((p) => (p.t < 0.15 ? Math.min(3, p.shade + 1) : p.shade)) });
    parts.push({ a: ankle, b: add(ankle, [0, 2, -0.3]), r1: 1.15, r2: 1, ramp: L.helm === 'kettle' ? C.SHOE : A, group: g });
  }
  if (L.cape) cape(parts, U, P, L.cape, L.ermine);
  // bassin + buste au tabard
  parts.push({ a: [0, 0, hipZ], r1: 2.7, ramp: L.tabard, group: 1 });
  parts.push({
    a: U([0, 0, 11]), b: U([0, 0, 17.6]), r1: 3, r2: 3.5, ramp: L.tabard, group: 1,
    tex: (p) => {
      if (L.cross && front(p, 0.4) && (Math.abs(p.ex) < p.r * 0.2 || Math.abs(p.t - 0.55) < 0.1)) return up1(C.GOLD, p.shade);
      if (Math.abs(p.t - 0.05) < 0.08) return (L.cross ? C.GOLD : C.LEATHER)[Math.max(1, p.shade)];
      return p.shade;
    },
  });
  for (const side of [-1, 1]) {
    parts.push({ a: U([side * 3.6, -0.2, 17.6]), r1: L.trims ? 2.3 : 2, ramp: A, group: 2 + (side > 0 ? 1 : 0),
      tex: L.trims ? (p) => (heightOn(p) < -0.35 ? up1(TR, p.shade) : p.shade) : undefined });
  }

  // bras
  const hands = {};
  for (const side of [-1, 1]) {
    const h = U(side < 0 ? P.hL : P.hR), g = side < 0 ? 6 : 7;
    const sh = U([side * 3.5, 0, 17.2]);
    const el = ik(sh, h, 4.3, 4.3, [side * 0.5, -0.6, -0.4]);
    parts.push({ a: sh, b: el, r1: 1.35, r2: 1.2, ramp: A, group: g });
    parts.push({ a: el, b: h, r1: 1.2, r2: 1.05, ramp: A, group: g, tex: trim });
    parts.push({ a: h, r1: 1.25, ramp: L.helm === 'kettle' ? C.LEATHER : A, group: g });
    hands[side] = h;
  }
  // épée (main droite)
  {
    const h = hands[1], d = P.sword, dl = Math.hypot(...d);
    const dir = d.map((v) => v / dl);
    const at = (k) => add(h, dir.map((v) => v * k));
    const perp = [dir[1], -dir[0], 0];
    parts.push({ a: at(-1.2), b: at(1), r1: 0.5, ramp: C.SHOE, group: 12 });
    parts.push({ a: add(at(1.1), perp.map((v) => v * 1.7)), b: add(at(1.1), perp.map((v) => v * -1.7)), r1: 0.5, ramp: C.GOLD, group: 12 });
    parts.push({ a: at(1.8), b: at(L.blen), r1: 0.62, r2: 0.35, ramp: L.blade, group: 12, tex: (p) => (Math.abs(p.ex) < 0.3 ? 3 : p.shade) });
  }
  // bouclier (bras gauche)
  {
    const sl = add(hands[-1], [-1.3, 0.9, 0]), S = L.shield;
    const round = L.helm === 'kettle';
    parts.push({
      a: add(sl, [0, 0, round ? 1.2 : 2.7]), b: add(sl, [0, 0.3, round ? -1.2 : -2.4]), r1: round ? 2.6 : 2.9, r2: round ? 2.6 : 1.6, ramp: S.ramp, group: 13,
      tex: (p) => {
        const d2 = Math.hypot(p.ex, p.ey) / p.r;
        if (d2 > 0.74) return S.rim[Math.min(3, p.shade)];
        if (S.cross && front(p, 0.2) && (Math.abs(p.ex) < p.r * 0.14 || Math.abs(p.ey + p.r * 0.1) < p.r * 0.14)) return up1(C.GOLD, p.shade);
        if (d2 < 0.22 && front(p, 0.2)) return S.boss[3];
        return p.shade;
      },
    });
  }
  // tête
  const hr = 3.1, head = U([0, 0.3, 17.6 + hr * 1.25]);
  if (L.helm === 'kettle') {
    // chapel de fer : visage découvert, calotte et large bord
    parts.push({ a: head, r1: hr, ramp: C.SKIN, group: 4 });
    for (const side of [-1, 1]) parts.push({ a: add(head, rotZ([side * hr * 0.36, hr * 0.85, -0.1], P.twist)), r1: 0.55, ramp: C.EYE, group: 5 });
    parts.push({ a: add(head, [0, 0, 1.3]), r1: hr + 0.1, ramp: A, group: 10, tex: (p) => (heightOn(p) < 0.35 ? null : p.shade) });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      parts.push({ a: add(head, [Math.cos(a) * (hr + 0.9), Math.sin(a) * (hr + 0.9), 2]), r1: 0.75, ramp: A, group: 10 });
    }
  } else {
    parts.push({
      a: head, r1: hr + 0.3, ramp: A, group: 4,
      tex: (p) => {
        const hs = heightOn(p);
        if (front(p, 0.3) && Math.abs(hs - 0.08) < 0.13) return [14, 12, 16]; // fente du heaume
        if (front(p, 0.5) && Math.abs(p.ex) < p.r * 0.12 && hs < 0.05) return Math.max(0, p.shade - 1);
        if (L.trims && Math.abs(p.ex) < p.r * 0.12 && hs > 0.3) return up1(TR, p.shade); // crête dorée
        return p.shade;
      },
    });
    if (L.helm === 'crown') {
      const n = L.bigCrown ? 10 : 8, rr = L.bigCrown ? 2.9 : 2.6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, top = i % 2 === 0;
        parts.push({ a: add(head, [Math.cos(a) * rr, Math.sin(a) * rr, 2.5 + (top ? (L.bigCrown ? 1.8 : 1.2) : 0)]), r1: top ? 0.85 : 0.7, ramp: C.GOLD, group: 11,
          tex: L.bigCrown && top ? (p) => (heightOn(p) > 0.4 ? C.LACQ[3] : p.shade) : undefined }); // rubis
      }
    }
    if (L.helm === 'horned') {
      for (const side of [-1, 1]) {
        parts.push({ a: add(head, rotZ([side * 2.6, 0, 1.2], P.twist)), b: add(head, rotZ([side * 4.4, 0.8, 2.6], P.twist)), r1: 0.95, r2: 0.7, ramp: C.BONE, group: 11 });
        parts.push({ a: add(head, rotZ([side * 4.4, 0.8, 2.6], P.twist)), b: add(head, rotZ([side * 4.6, 1.6, 4.8], P.twist)), r1: 0.7, r2: 0.3, ramp: C.BONE, group: 11 });
      }
    }
    if (L.helm === 'winged') {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          parts.push({ a: add(head, rotZ([side * 2.8, -0.3, 0.8 + i * 0.4], P.twist)), b: add(head, rotZ([side * (4.4 + i * 0.5), -1 - i * 0.5, 2.6 + i * 1.3], P.twist)),
            r1: 0.75, r2: 0.45, ramp: C.PEARL, group: 11 });
        }
      }
    }
    if (L.halo) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        parts.push({ a: add(head, [Math.cos(a) * 3, Math.sin(a) * 3, 6.6]), r1: 0.5, ramp: C.GLOW, group: 17 });
      }
    }
    if (L.plume) {
      const k = L.plume;
      parts.push({ a: add(head, rotZ([0, -0.6, 3.2], P.twist)), b: add(head, rotZ([0, -3.8 * k, 3.4 + 2 * k], P.twist)), r1: 1.3 * Math.min(1.3, k), r2: 0.6, ramp: C.PLUME, group: 5 });
    }
  }

  applyVariant(parts, P, C.HAIR);
  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall);
  return parts;
}

export const knight = { anims: HUMAN_ANIMS, looks: LOOKS, pose, parts };
