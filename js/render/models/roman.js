// Légionnaire romain : tunique rouge, lorica segmentata (bandes d'acier), galea à
// couvre-joues, grand scutum rouge et or, glaive court tenu en estoc ; pilum lancé.
// Le centurion porte la crête transversale, le légat la cuirasse musclée, César la
// couronne de laurier et l'aigle de la légion.
import { rotZ, add, ik, ramp, hash } from '../raster.js';
import { C, TAU, up1, front, heightOn, keyed, applyBlood, applyFall, cape, HUMAN_ANIMS, applyVariant } from './common.js';

const BRONZE = ramp('#4a2c10', '#7e5220', '#b07a34', '#dcaa5a');
const TUNIC = ramp('#4a0c10', '#82161c', '#b4242a', '#dc4a44');
const WHITE = ramp('#8a8478', '#c0b8a8', '#e4ddd0', '#fbf8f0');
const IMPERIAL = ramp('#2a0a2a', '#521a52', '#7a2a78', '#a8509e');   // pourpre impériale
const LAUREL = ramp('#4a3a08', '#8a6e12', '#c8a024', '#f0d460');

export const LOOKS = [
  { // 1 Tiro (recrue) : tunique seule, casque de bronze à bouton, scutum de bois
    scale: 0.96, armor: null, tunic: TUNIC, helm: 'monte', helmet: BRONZE, crest: null, scutum: { ramp: C.WOOD, rim: C.IRON, boss: C.IRON, motif: false }, small: true, blade: C.STEEL, blen: 7,
  },
  { // 2 Légionnaire : lorica segmentata, galea d'acier, scutum rouge à l'aigle d'or
    scale: 1, armor: 'seg', metal: C.STEEL, tunic: TUNIC, helm: 'galea', helmet: C.STEEL, crest: null, scutum: { ramp: TUNIC, rim: BRONZE, boss: BRONZE, motif: true }, blade: C.STEEL, blen: 7.5,
  },
  { // 3 Vétéran : crête rouge d'avant en arrière
    scale: 1.04, armor: 'seg', metal: C.STEEL, tunic: TUNIC, helm: 'galea', helmet: C.STEEL, crest: 'long', crestRamp: C.PLUME, scutum: { ramp: TUNIC, rim: BRONZE, boss: BRONZE, motif: true }, blade: C.STEEL, blen: 8,
  },
  { // 4 Optio : casque de bronze, grande crête, cape rouge (sagum)
    scale: 1.07, armor: 'seg', metal: C.STEEL, tunic: TUNIC, helm: 'galea', helmet: BRONZE, crest: 'long', crestRamp: C.PLUME, crestK: 1.25, cape: TUNIC,
    scutum: { ramp: TUNIC, rim: C.GOLD, boss: C.GOLD, motif: true }, blade: C.STEEL, blen: 8,
  },
  { // 5 Centurion : crête transversale, phalères d'or, jambières d'argent
    scale: 1.11, armor: 'seg', metal: C.SILVER, tunic: TUNIC, helm: 'galea', helmet: C.SILVER, crest: 'trans', crestRamp: C.PLUME, cape: TUNIC, phalerae: true, greaves: C.SILVER,
    scutum: { ramp: TUNIC, rim: C.GOLD, boss: C.GOLD, motif: true }, blade: C.STEEL, blen: 8.5,
  },
  { // 6 Tribun : cuirasse musclée d'acier, ptéruges blancs, haute crête blanche
    scale: 1.14, armor: 'muscle', metal: C.SILVER, tunic: WHITE, pteruges: WHITE, helm: 'galea', helmet: C.SILVER, crest: 'long', crestRamp: WHITE, crestK: 1.4, cape: TUNIC, greaves: C.SILVER,
    scutum: { ramp: TUNIC, rim: C.SILVER, boss: C.SILVER, motif: true }, blade: C.STEEL, blen: 9,
  },
  { // 7 Légat : cuirasse musclée de bronze doré, manteau pourpre, crête rouge
    scale: 1.18, armor: 'muscle', metal: C.GOLDARM, tunic: TUNIC, pteruges: TUNIC, helm: 'galea', helmet: C.GOLDARM, crest: 'long', crestRamp: C.PLUME, crestK: 1.5, cape: IMPERIAL, greaves: C.GOLDARM,
    scutum: { ramp: IMPERIAL, rim: C.GOLD, boss: C.GOLD, motif: true }, blade: C.GLOW, blen: 9,
  },
  { // 8 César : cuirasse d'or, couronne de laurier, manteau pourpre, glaive légendaire, aigle de la légion
    scale: 1.23, armor: 'muscle', metal: C.GOLDARM, tunic: IMPERIAL, pteruges: C.GOLD, helm: 'laurel', cape: IMPERIAL, greaves: C.GOLDARM, aquila: true,
    scutum: { ramp: IMPERIAL, rim: C.GOLD, boss: C.GOLD, motif: true }, blade: C.GLOW, blen: 10,
  },
];

function basePose() {
  return {
    fL: [-1.9, 0.6, 0], fR: [1.9, -0.4, 0], hL: [-3.4, 3.6, 11], hR: [3.9, 2.6, 9.8],
    bob: 0, lean: 0.2, twist: 0, fall: 0, blood: 0, sword: [0.15, 0.55, 0.82], pilum: 0,
  };
}

const STEP = { fL: [-1.9, 2.8, 0], fR: [1.9, -2.2, 0] };
const DRAW = { hR: [3.8, -1.8, 12.5], hL: [-2.6, 4.6, 11.5], sword: [0.05, 0.95, 0.1], twist: -0.25, lean: 0.2 };
const STAB = { hR: [1.8, 8.2, 12.5], hL: [-2.8, 4.8, 11.5], sword: [0, 1, 0.05], twist: 0.35, lean: 1.5, ...STEP };

function pose(anim, t) {
  const p = basePose(), g = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  switch (anim) {
    case 'idle':
      p.bob = s * 0.25; p.hR[2] += s * 0.25; p.hL[2] += s * 0.2;
      return p;
    case 'walk': // pas cadencé, bouclier devant
      p.fL = [-1.9, s * 3, Math.max(0, c) * 1.3];
      p.fR = [1.9, -s * 3, Math.max(0, -c) * 1.3];
      p.bob = (1 - Math.abs(s)) * 0.6 - 0.3;
      p.twist = s * 0.08; p.lean = 0.5; p.hR[2] += s * 0.4; p.sword = [0.2, 0.7, 0.68];
      return p;
    case 'attack': // estoc derrière le bouclier
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.35, p: DRAW }, { t: 0.55, p: STAB }, { t: 0.75, p: { ...STAB, hR: [2, 7.4, 12] } }, { t: 1, p: g }], t);
    case 'attack2': // coup de bouclier (umbo)
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { hL: [-3.6, 1.2, 11], twist: 0.35, lean: -0.2, hR: [4.2, 0, 11] } },
        { t: 0.6, p: { hL: [-1.2, 8, 12], twist: -0.45, lean: 1.8, hR: [4.4, 1, 10.5], ...STEP } },
        { t: 0.8, p: { hL: [-1.4, 7.4, 12], twist: -0.4, lean: 1.6, hR: [4.4, 1, 10.5], ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'combo': // deux estocs
      return keyed(basePose, [
        { t: 0, p: g }, { t: 0.2, p: DRAW }, { t: 0.4, p: STAB }, { t: 0.55, p: DRAW },
        { t: 0.71, p: { ...STAB, hR: [3, 8, 14], sword: [0.1, 1, 0.25] } }, { t: 1, p: g },
      ], t);
    case 'spin':
      Object.assign(p, { twist: t * TAU, hR: [5.4, 1.5, 12.5], hL: [-4, 2, 12], sword: [0.95, 0.25, 0.08], bob: -0.8, lean: 0.6, fL: [-2.6, 0.5, 0], fR: [2.6, -0.5, 0] });
      return p;
    case 'special': // Gloire de Rome : bond, glaive abattu au sol
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.28, p: { hR: [1.5, 0.5, 25], hL: [-3, 3, 16], sword: [0, -0.3, 0.95], lean: -0.8, bob: 2.5, fL: [-1.9, 0, 2.5], fR: [1.9, 0, 2.5] } },
        { t: 0.57, p: { hR: [1.5, 7.5, 5], hL: [-3, 5, 9], sword: [0, 0.55, -0.83], lean: 3, bob: -2.2, fL: [-2.2, 2.5, 0], fR: [2.2, -2, 0] } },
        { t: 0.8, p: { hR: [1.5, 7.5, 5], hL: [-3, 5, 9], sword: [0, 0.55, -0.83], lean: 2.8, bob: -2, fL: [-2.2, 2.5, 0], fR: [2.2, -2, 0] } },
        { t: 1, p: g },
      ], t);
    case 'charge': // ruée, scutum en avant
      Object.assign(p, {
        lean: 3, bob: -0.5, twist: -0.25, hL: [-0.8, 7, 13], hR: [4.5, -1.5, 12], sword: [0.3, 0.6, 0.75],
        fL: [-1.9, s * 4.2, Math.max(0, c) * 2.2], fR: [1.9, -s * 4.2, Math.max(0, -c) * 2.2],
      });
      return p;
    case 'cast': { // tortue : bouclier levé au-dessus de la tête
      const up = { hL: [-0.6, 2.4, 24], hR: [4, 3.5, 11], sword: [0.1, 0.95, 0.2], bob: -0.6, lean: 0.3 };
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.4, p: up }, { t: 0.8, p: up }, { t: 1, p: g }], t);
    }
    case 'cheer': { // glaive levé au ciel
      const up = { hR: [1.5, 2, 26], sword: [0, 0.15, 0.99], bob: 0.6, lean: -0.6 };
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.4, p: up }, { t: 0.75, p: up }, { t: 1, p: g }], t);
    }
    case 'throw': // pilum : bras armé loin derrière, puis lancé
      return keyed(basePose, [
        { t: 0, p: { ...g, pilum: 1, hR: [4.2, 0, 16], sword: [0.1, 0.9, 0.4] } },
        { t: 0.35, p: { hR: [4, -3.5, 20], sword: [0.05, 0.85, 0.5], lean: -0.7, twist: -0.5, pilum: 1, fR: [1.9, -2.5, 0] } },
        { t: 0.5, p: { hR: [2.4, 6, 17], sword: [0, 0.95, 0.3], lean: 1.4, twist: 0.35, pilum: 1, ...STEP } },
        { t: 0.6, p: { hR: [2, 6.5, 13], sword: [0, 0.9, -0.2], lean: 1.4, twist: 0.35, pilum: 0, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'hurt':
      Object.assign(p, { lean: -1.6, bob: -0.4, hR: [5, -0.5, 14], hL: [-4.4, 2, 13], sword: [0.6, 0, 0.8], fL: [-2.2, 1.5, 0], fR: [2.2, -1, 0] });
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
  const M = L.metal || C.STEEL;
  const bands = (n) => (p) => { const f = (p.t * n) % 1; return f < 0.2 ? Math.max(0, p.shade - 1) : f > 0.8 ? up1(M, p.shade) : p.shade; };

  // jambes nues, caligae (sandales cloutées), jambières pour les gradés
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 1.9, 0, hipZ], ankle = [f[0], f[1], 1.2 + f[2]];
    const knee = ik(hj, ankle, 5.4, 5.2, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 1.65, r2: 1.4, ramp: C.SKIN, group: g });
    parts.push({ a: knee, b: ankle, r1: 1.4, r2: 1.15, ramp: L.greaves || C.SKIN, group: g,
      tex: L.greaves ? (p) => (p.t < 0.15 ? up1(L.greaves, p.shade) : p.shade) : undefined });
    parts.push({ a: ankle, b: add(ankle, [0, 2, -0.3]), r1: 1.1, r2: 0.95, ramp: C.LEATHER, group: g,
      tex: (p) => (hash(p.x, p.y >> 1, 5) < 0.3 ? C.SKIN[Math.max(1, p.shade)] : p.shade) }); // lanières
  }
  if (L.cape) cape(parts, U, P, L.cape);
  // jupe de la tunique (ptéruges en lanières pour les officiers)
  parts.push({ a: [0, 0, hipZ], r1: 2.7, ramp: L.tunic, group: 1 });
  parts.push({
    a: U([0, 0, 12.4]), b: [0, 0.3 + lean * 0.3, 8 + P.bob], r1: 3.05, r2: 3.7, ramp: L.tunic, group: 1,
    tex: L.pteruges ? (p) => ((((p.ex / p.r) * 4 + 20) % 1) < 0.5 && p.t > 0.25 ? L.pteruges[p.shade] : (((p.ex / p.r) * 4 + 20) % 1) < 0.58 ? Math.max(0, p.shade - 1) : p.shade) : undefined,
  });
  // buste : tunique, lorica segmentata ou cuirasse musclée
  parts.push({
    a: U([0, 0, 11.5]), b: U([0, 0, 17.6]), r1: 3.05, r2: 3.55, ramp: L.armor ? M : L.tunic, group: 1,
    tex: (p) => {
      if (Math.abs(p.t - 0.06) < 0.08) return (L.armor ? BRONZE : C.LEATHER)[Math.max(1, p.shade)]; // ceinturon
      if (L.armor === 'seg') {
        if (front(p, 0.55) && Math.abs(p.ex) < p.r * 0.09) return BRONZE[Math.min(3, p.shade + 1)]; // fermoirs
        return bands(6)(p);
      }
      if (L.armor === 'muscle' && front(p, 0.3)) {
        const ax = Math.abs(p.ex / p.r);
        if (ax < 0.06 && p.t < 0.7) return Math.max(0, p.shade - 1);                // ligne blanche
        if (Math.abs(p.t - 0.68 + ax * 0.35) < 0.05) return Math.max(0, p.shade - 1); // pectoraux
        if (ax < 0.4 && (Math.abs(p.t - 0.45) < 0.03 || Math.abs(p.t - 0.3) < 0.03)) return Math.max(0, p.shade - 1); // abdominaux
        if (p.t > 0.75 && ax > 0.2 && ax < 0.6) return up1(M, p.shade);
      }
      return p.shade;
    },
  });
  // épaulières
  if (L.armor) {
    for (const side of [-1, 1]) {
      parts.push(L.armor === 'seg'
        ? { a: U([side * 3.3, -0.2, 18.1]), b: U([side * 4.5, 0, 15.6]), r1: 2, r2: 1.7, ramp: M, group: 2 + (side > 0 ? 1 : 0), tex: bands(4) }
        : { a: U([side * 3.6, -0.2, 17.6]), r1: 1.9, ramp: M, group: 2 + (side > 0 ? 1 : 0), tex: (p) => (heightOn(p) < -0.35 ? up1(C.GOLD, p.shade) : p.shade) });
    }
  }
  if (L.phalerae) for (const [x, z] of [[-1.5, 16], [1.5, 16], [0, 14.2], [-1.5, 12.6], [1.5, 12.6]]) parts.push({ a: U([x, 3.15, z]), r1: 0.65, ramp: C.GOLD, group: 2 });

  // bras : manches courtes de la tunique, avant-bras nus
  const hands = {};
  for (const side of [-1, 1]) {
    const h = U(side < 0 ? P.hL : P.hR), g = side < 0 ? 6 : 7;
    const sh = U([side * 3.5, 0, 17.2]);
    const el = ik(sh, h, 4.3, 4.3, [side * 0.5, -0.6, -0.4]);
    parts.push({ a: sh, b: el, r1: 1.35, r2: 1.2, ramp: L.tunic, group: g, tex: (p) => (p.t > 0.55 ? C.SKIN[p.shade] : p.shade) });
    parts.push({ a: el, b: h, r1: 1.15, r2: 1, ramp: C.SKIN, group: g, tex: (p) => (p.t > 0.7 && L.armor ? C.LEATHER[p.shade] : p.shade) });
    parts.push({ a: h, r1: 1.2, ramp: C.SKIN, group: g });
    hands[side] = h;
  }
  // glaive (gladius) ou pilum dans la main droite
  {
    const h = hands[1], d = P.sword, dl = Math.hypot(...d), dir = d.map((v) => v / dl);
    const at = (k) => add(h, dir.map((v) => v * k));
    if (P.pilum > 0.5) {
      parts.push({ a: at(-6), b: at(4), r1: 0.42, ramp: C.WOOD, group: 12 });
      parts.push({ a: at(4), b: at(8), r1: 0.3, ramp: C.STEEL, group: 12 });
      parts.push({ a: at(8), b: at(9), r1: 0.45, r2: 0.15, ramp: C.STEEL, group: 12 });
    } else {
      parts.push({ a: at(-1.3), b: at(0.6), r1: 0.5, ramp: C.BONE, group: 12 });
      parts.push({ a: at(-1.6), r1: 0.75, ramp: BRONZE, group: 12 });
      parts.push({ a: at(0.9), r1: 0.9, ramp: BRONZE, group: 12 });
      parts.push({ a: at(1.4), b: at(L.blen - 1.2), r1: 0.7, r2: 0.62, ramp: L.blade, group: 12, tex: (p) => (Math.abs(p.ex) < 0.25 ? 3 : p.shade) });
      parts.push({ a: at(L.blen - 1.2), b: at(L.blen), r1: 0.62, r2: 0.15, ramp: L.blade, group: 12 });
    }
  }
  // scutum : grand bouclier bombé (rouge, aigle et éclairs d'or), umbo au centre
  {
    const S = L.scutum, sl = add(hands[-1], [-0.9, 1, 0]), k = L.small ? 0.82 : 1;
    parts.push({
      a: add(sl, [0, 0, 3.1 * k]), b: add(sl, [0, 0.25, -3.1 * k]), r1: 2.75 * k, ramp: S.ramp, group: 13,
      tex: (p) => {
        if (Math.abs(p.ex) > p.r * 0.9 || p.t < 0.04 || p.t > 0.96) return S.rim[Math.min(3, p.shade)];
        if (!front(p, 0.1)) return p.shade;
        const ax = Math.abs(p.ex / p.r), dt = Math.abs(p.t - 0.5);
        if (dt < 0.1 && ax < 0.24) return S.boss[Math.min(3, p.shade + 1)];
        if (S.motif && Math.abs(dt - 0.25) < 0.03 && ax < 0.5) return up1(C.GOLD, p.shade); // ailes d'or
        return p.shade;
      },
    });
  }
  // aigle de la légion (César) : hampe dans le dos, aigle d'or aux ailes ouvertes, vexillum
  if (L.aquila) {
    const base = U([0, -3.4, 13]), top = U([0, -3.7, 34]);
    parts.push({ a: base, b: top, r1: 0.45, ramp: C.WOOD, group: 14 });
    for (let i = 0; i < 4; i++) {
      const z = 27.5 - i * 1;
      parts.push({ a: U([-2, -3.7, z]), b: U([2, -3.7, z]), r1: 0.6, ramp: TUNIC, group: 15, tex: (p) => (i === 0 || i === 3 ? C.GOLD[Math.max(1, p.shade)] : p.shade) });
    }
    const e = U([0, -3.7, 35]);
    parts.push({ a: e, r1: 1.2, ramp: C.GOLD, group: 15 });
    parts.push({ a: add(e, [0, 0.6, 1.2]), r1: 0.7, ramp: C.GOLD, group: 15 });
    for (const side of [-1, 1]) parts.push({ a: add(e, [side * 0.8, 0, 0.3]), b: add(e, [side * 3.4, -0.2, 2.6]), r1: 0.75, r2: 0.4, ramp: C.GOLD, group: 15 });
  }

  // tête et casque
  const hr = 3.1, head = U([0, 0.3, 17.6 + hr * 1.25]);
  const H = (v) => add(head, rotZ(v, P.twist));
  const laurel = L.helm === 'laurel';
  parts.push({ a: head, r1: hr, ramp: C.SKIN, group: 4,
    tex: laurel ? (p) => (heightOn(p) > 0.55 || !front(p, 0.1) ? C.HAIR[p.shade] : p.shade) : undefined });
  for (const side of [-1, 1]) parts.push({ a: H([side * hr * 0.36, hr * 0.85, -0.1]), r1: 0.55, ramp: C.EYE, group: 5 });
  if (laurel) {
    // couronne de laurier : feuilles d'or tout autour, ouverte au-dessus du front
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + 0.2, da = Math.abs((((a - Math.PI / 2) % TAU) + TAU + Math.PI) % TAU - Math.PI);
      if (da < 0.5) continue;
      parts.push({ a: H([Math.cos(a) * (hr + 0.2), Math.sin(a) * (hr + 0.2), 1.2 + (i % 2) * 0.5]), r1: 0.7, ramp: LAUREL, group: 11 });
    }
  } else {
    const HM = L.helmet;
    parts.push({ a: add(head, [0, -0.2, 0.7]), r1: hr + 0.25, ramp: HM, group: 10,
      tex: (p) => {
        const hs = heightOn(p);
        if (front(p, -0.05) && hs < 0.4) return null;                                  // visage découvert
        if (Math.abs(hs - 0.42) < 0.07 && front(p, -0.3)) return up1(BRONZE, p.shade);  // bandeau frontal
        return p.shade;
      } });
    for (const side of [-1, 1]) parts.push({ a: H([side * 2.6, 1, 0]), b: H([side * 2.4, 1.6, -2.2]), r1: 0.75, r2: 0.6, ramp: HM, group: 11 }); // couvre-joues
    parts.push({ a: H([0, -2.2, -0.2]), b: H([0, -3.4, -1.6]), r1: 1.9, r2: 1.5, ramp: HM, group: 10 });                                      // couvre-nuque
    if (L.helm === 'monte') parts.push({ a: H([0, 0, hr + 1]), r1: 0.7, ramp: HM, group: 11 });                                                 // bouton
    const CR = L.crestRamp, k = L.crestK || 1;
    if (L.crest === 'long') {
      for (let i = 0; i <= 7; i++) {
        const a = -0.35 + (i / 7) * (Math.PI * 0.85);
        parts.push({ a: H([0, Math.cos(a) * (hr + 0.6 * k), 1 + Math.sin(a) * (hr + 0.6 * k) * 0.8 + k * 0.6]), r1: 0.95 * k, ramp: CR, group: 11,
          tex: (p) => (hash(p.x, p.y, 13) < 0.2 ? Math.max(0, p.shade - 1) : p.shade) });
      }
    } else if (L.crest === 'trans') {
      for (let i = -4; i <= 4; i++) {
        const x = i * 0.95;
        parts.push({ a: H([x, 0.2, hr + 1.6 - x * x * 0.06]), r1: 1.05, ramp: CR, group: 11, tex: (p) => (hash(p.x, p.y, 13) < 0.2 ? Math.max(0, p.shade - 1) : p.shade) });
      }
    }
  }

  applyVariant(parts, P, C.HAIR);
  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall);
  return parts;
}

export const roman = { anims: { ...HUMAN_ANIMS, throw: { frames: 6, fps: 11, once: true } }, looks: LOOKS, pose, parts };
