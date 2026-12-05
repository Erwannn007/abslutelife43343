// Homme-ours : énorme, fourrure, bosse d'épaules, gros ventre clair, museau, oreilles
// rondes, griffes. Il se bat à mains nues : coups de patte, morsure, rugissement qui
// terrifie, frappe au sol, galop à quatre pattes.
import { rotZ, add, ik, hash, ramp } from '../raster.js';
import { C, TAU, up1, front, heightOn, keyed, applyBlood, applyFall, liftAll, BEAST_ANIMS, applyVariant, weapon, workPose, WORK_ANIMS } from './common.js';

// Apparence par niveau (1 → 8).
export const LOOKS = [
  { scale: 1.0, fur: C.FUR, claws: C.BONE },                                                        // 1 Ourson
  { scale: 1.08, fur: C.FUR, claws: C.BONE, harness: true, necklace: true },                        // 2 Chasseur
  { scale: 1.14, fur: C.FUR_DARK, claws: C.BONE, harness: true, necklace: true, pads: C.LEATHER },  // 3 Guerrier ours
  { scale: 1.2, fur: C.FUR, claws: C.BONE, paint: true, necklace: true, harness: true },            // 4 Berserker (peintures bleues)
  { scale: 1.26, fur: C.FUR_GRIZZLY, claws: C.STEEL, pads: C.IRON, chains: true, necklace: true },  // 5 Gardien
  { scale: 1.3, fur: C.FUR_DARK, claws: C.STEEL, helm: 'antlers', helmRamp: C.BONE, runes: C.GLOW, pelt: C.FUR_GRIZZLY, necklace: true }, // 6 Chaman
  { scale: 1.36, fur: C.FUR_GRIZZLY, claws: C.STEEL, armor: C.IRON, pads: C.IRON, spikes: true, helm: 'antlers', helmRamp: C.IRON, chains: true }, // 7 Ours de guerre
  { scale: 1.45, fur: C.FUR_WHITE, claws: C.GLOW, armor: C.SILVER, trims: C.GOLD, pads: C.SILVER, helm: 'antlers', helmRamp: C.GOLD, crown: true,
    runes: C.GLOW, pelt: C.ROYAL, glowEyes: true },                                                 // 8 Roi ancestral
];

function basePose() {
  return {
    fL: [-2.6, 0.4, 0], fR: [2.6, -0.4, 0], hL: [-5.4, 2.4, 11], hR: [5.4, 2.8, 11.5],
    bob: 0, lean: 1, twist: 0, pitch: 0, jaw: 0, headUp: 0, handsAbs: 0, fall: 0, blood: 0, lift: 0, wd: [0.35, 0.4, 0.85],
  };
}

const STEP = { fL: [-2.6, 3, 0], fR: [2.6, -2.2, 0] };
const RW = { hR: [6.5, -1, 21], lean: -0.4, twist: -0.4, jaw: 0.4 };          // patte droite armée
const RS = { hR: [-1.5, 7, 9], lean: 2.6, twist: 0.5, jaw: 0.8, ...STEP };     // coup de patte droite
const LW = { hL: [-6.5, -1, 21], lean: -0.4, twist: 0.4, jaw: 0.4 };
const LS = { hL: [1.5, 7, 9], lean: 2.6, twist: -0.5, jaw: 0.8, ...STEP };
const ROAR = { headUp: 1.2, jaw: 1, lean: -1.4, bob: 1, hL: [-7, 1, 22], hR: [7, 1, 22.5] };

const WORK_R = { x: 5.4, sh: 18, hip: 9, reach: 7 };

function pose(anim, t) {
  const p = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  const g = basePose();
  const w = WORK_ANIMS[anim] && workPose(anim, t, WORK_R, basePose);
  if (w) return Object.assign(p, w);
  switch (anim) {
    case 'idle': // respiration, tête qui se balance
      p.bob = s * 0.5; p.twist = s * 0.08; p.hL[2] += s * 0.4; p.hR[2] += s * 0.4; p.jaw = Math.max(0, Math.sin(ph * 2)) * 0.15;
      return p;
    case 'walk': // pas pesants, chaloupés
      Object.assign(p, {
        fL: [-2.6, s * 2.8, Math.max(0, c) * 1.5], fR: [2.6, -s * 2.8, Math.max(0, -c) * 1.5],
        hL: [-5.4, -s * 2.4, 11.5], hR: [5.4, s * 2.4 + 0.6, 11.5], twist: s * 0.2, lean: 1.4, bob: (1 - Math.abs(s)) * 1.1 - 0.5,
      });
      return p;
    case 'attack': // coup de patte en diagonale
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.35, p: RW }, { t: 0.55, p: RS }, { t: 0.75, p: RS }, { t: 1, p: g }], t);
    case 'attack2': // morsure : il ouvre grand puis plonge la gueule en avant
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { lean: -0.6, headUp: 0.7, jaw: 1, hL: [-6, 1, 15], hR: [6, 1, 15] } },
        { t: 0.55, p: { lean: 3.8, bob: -1.5, jaw: 0.05, headUp: -0.4, hL: [-4, 5.5, 10], hR: [4, 5.5, 10], ...STEP } },
        { t: 0.75, p: { lean: 3.4, bob: -1.2, jaw: 0, hL: [-4, 5, 10], hR: [4, 5, 10], ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'combo': // déchiquetage : patte droite puis patte gauche
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.2, p: RW }, { t: 0.43, p: RS }, { t: 0.57, p: LW }, { t: 0.71, p: LS }, { t: 1, p: g }], t);
    case 'cast': // rugissement dressé, bras grands ouverts
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.3, p: ROAR }, { t: 0.75, p: { ...ROAR, bob: 1.4 } }, { t: 1, p: g }], t);
    case 'special': // frappe au sol : dressé, puis les deux pattes s'abattent
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { lift: 4, lean: -1, headUp: 1, jaw: 1, hL: [-3, 1, 27], hR: [3, 1, 27] } },
        { t: 0.57, p: { lift: 0, lean: 3, pitch: 0.55, bob: -2.5, jaw: 1, hL: [-3, 6.5, 2], hR: [3, 6.5, 2] } },
        { t: 0.8, p: { lean: 3, pitch: 0.5, bob: -2.2, jaw: 0.6, hL: [-3, 6.5, 2], hR: [3, 6.5, 2] } },
        { t: 1, p: g },
      ], t);
    case 'charge': // galop à quatre pattes
      Object.assign(p, {
        pitch: 1.2, lean: 0, handsAbs: 1, headUp: 1.2, jaw: 0.5, bob: Math.abs(s) * 1.2 - 1,
        hL: [-2.4, 9.5 + s * 2.6, 1 + Math.max(0, -c) * 2.2], hR: [2.4, 9.5 + s * 2.6, 1 + Math.max(0, -c) * 2.2],
        fL: [-2.6, -s * 3, Math.max(0, c) * 2], fR: [2.6, -s * 3, Math.max(0, c) * 2],
      });
      return p;
    case 'cheer': // rugit de victoire en se dressant
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.3, p: { ...ROAR, lift: 2 } }, { t: 0.6, p: ROAR }, { t: 1, p: g }], t);
    case 'hurt':
      Object.assign(p, { lean: -1.4, bob: -0.6, jaw: 0.8, headUp: 0.4, hL: [-6, 3, 15], hR: [6, 1, 14], fL: [-2.8, 1.5, 0], fR: [2.8, -1, 0] });
      return p;
    case 'die':
      Object.assign(p, { fall: t, blood: t > 0.5 ? 1 : 0, jaw: 0.6, hL: [-8, 1.5, 11], hR: [8, 0, 12], fL: [-3.2, 0, 0], fR: [3, 1, 0] });
      return p;
  }
  return p;
}

function parts(P, L) {
  const parts = [];
  const hipZ = 9 + P.bob, lean = P.lean;
  const cp = Math.cos(P.pitch), sp = Math.sin(P.pitch);
  // haut du corps : torsion, penché, et basculé vers l'avant (pitch) autour des hanches
  const U = (p) => {
    const r = rotZ(p, P.twist);
    const y = r[1] + lean * Math.max(0, r[2] - 9) / 9, pz = r[2] - 9;
    return [r[0], y * cp + pz * sp, -y * sp + pz * cp + 9 + P.bob];
  };
  const F = L.fur, A = L.armor;
  const furTex = (p) => (hash(p.x, p.y, 23) < 0.18 ? Math.max(0, p.shade - 1) : p.shade); // poil
  const runes = (p) => (L.runes && front(p, 0.3) && ((p.x + p.y * 2) % 7 === 0) ? L.runes[3] : null);

  // jambes courtes et massives, pattes griffues
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 2.6, 0, hipZ], ankle = [f[0], f[1], 1.4 + f[2]];
    const knee = ik(hj, ankle, 4.6, 4.2, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 2.7, r2: 2.4, ramp: F, group: g, tex: furTex });
    parts.push({ a: knee, b: ankle, r1: 2.3, r2: 2, ramp: A || F, group: g, tex: A ? undefined : furTex });
    parts.push({ a: ankle, b: add(ankle, [0, 2.2, -0.3]), r1: 1.7, r2: 1.5, ramp: F, group: g });
    for (let i = -1; i <= 1; i++) parts.push({ a: add(ankle, [i * 0.8, 3.2, -0.6]), b: add(ankle, [i * 0.9, 4, -1]), r1: 0.35, r2: 0.15, ramp: L.claws, group: g });
  }
  if (L.pelt) {
    parts.push({ a: U([0, -3.6, 19]), b: [0, -4.4 - lean * 0.2, 4.4 + P.bob], r1: 2.4, r2: 2.9, ramp: L.pelt, group: 14, tex: (p) => (front(p, 0.2) ? null : furTex(p)) });
  }
  // ventre clair, buste, bosse
  parts.push({ a: [0, 0, hipZ], r1: 4, ramp: F, group: 1, tex: furTex });
  parts.push({ a: U([0, 1, 11.5]), r1: 4.3, ramp: A || F, group: 1, tex: (p) => runes(p) || (A ? p.shade : front(p, 0.45) ? up1(C.MUZZLE, Math.min(2, p.shade)) : furTex(p)) });
  parts.push({
    a: U([0, 0, 9.5]), b: U([0, 0.4, 19]), r1: 4.6, r2: 5.2, ramp: A || F, group: 1,
    tex: (p) => {
      const rn = runes(p); if (rn) return rn;
      if (L.harness && front(p, 0) && Math.abs(Math.abs(p.ex / p.r) - (p.t - 0.2) * 0.9) < 0.12) return C.LEATHER[Math.max(1, p.shade)]; // sangles
      if (L.paint && front(p, 0.3) && Math.abs(p.ex / p.r) < 0.6 && ((p.t * 6) | 0) % 2 === 0 && Math.abs(p.ex / p.r) > 0.2) return C.BLUE[Math.max(2, p.shade)];
      if (L.chains && front(p, 0.1) && Math.abs(p.ex / p.r + (p.t - 0.6) * 1.2) < 0.1) return C.IRON[(p.x + p.y) % 2 ? 3 : 1];
      if (A && L.trims && (p.t > 0.88 || p.t < 0.1)) return up1(L.trims, p.shade);
      if (!A && front(p, 0.5)) return up1(C.MUZZLE, Math.min(2, p.shade));
      return A ? p.shade : furTex(p);
    },
  });
  parts.push({ a: U([0, -1.8, 19.4]), r1: 3.7, ramp: F, group: 1, tex: furTex }); // bosse
  if (L.necklace) for (let i = -2; i <= 2; i++) parts.push({ a: U([i * 1.3, 2.4 - Math.abs(i) * 0.5, 19.4 - Math.abs(i) * 0.3]), r1: 0.55, ramp: C.BONE, group: 13 });
  if (L.pads) {
    for (const side of [-1, 1]) {
      const pad = U([side * 4.6, 0, 19.2]);
      parts.push({ a: pad, r1: 2.5, ramp: L.pads, group: 2 + (side > 0 ? 1 : 0), tex: L.trims ? (p) => (heightOn(p) < -0.3 ? up1(L.trims, p.shade) : p.shade) : undefined });
      if (L.spikes) parts.push({ a: add(pad, [side * 0.8, 0, 1.8]), b: add(pad, [side * 1.6, 0, 4.2]), r1: 0.6, r2: 0.15, ramp: C.BONE, group: 2 + (side > 0 ? 1 : 0) });
    }
  }

  // bras et pattes avant griffues (au sol pendant le galop)
  for (const side of [-1, 1]) {
    const hp = side < 0 ? P.hL : P.hR, g = side < 0 ? 6 : 7;
    const h = P.handsAbs ? [hp[0], hp[1], hp[2] + P.bob] : U(hp);
    const sh = U([side * 4.8, 0.4, 18.2]);
    const el = ik(sh, h, 5, 4.6, [side * 0.5, -0.6, -0.4]);
    parts.push({ a: sh, b: el, r1: 2.5, r2: 2.3, ramp: F, group: g, tex: furTex });
    parts.push({ a: el, b: h, r1: 2.3, r2: 2.1, ramp: F, group: g, tex: A ? (p) => (p.t > 0.5 ? A[Math.max(1, p.shade)] : furTex(p)) : furTex });
    parts.push({ a: h, r1: 2.1, ramp: F, group: g });
    if (side > 0 && L.weapon) weapon(parts, h, P.wd, L.weapon);
    const fwd = P.handsAbs ? [0, 1, -0.2] : [0, 0.9, 0.3];
    for (let i = -1; i <= 1; i++) {
      const base = add(h, [i * 0.9, fwd[1] * 1.6, fwd[2] * 1.6]);
      parts.push({ a: base, b: add(base, [i * 0.4, fwd[1] * 1.6, fwd[2] * 1.6 - 0.6]), r1: 0.42, r2: 0.15, ramp: L.claws, group: g });
    }
  }

  // tête : museau, mâchoire qui s'ouvre, oreilles rondes
  const hr = 3.5, head = U([0, 2.6 + lean * 0.2 - P.headUp * 0.8, 22.3 + P.headUp * 0.6]);
  const H = (v) => add(head, rotZ([v[0], v[1], v[2] + P.headUp * v[1] * 0.25], P.twist)); // museau relevé quand il rugit
  parts.push({ a: head, r1: hr, ramp: F, group: 4, tex: furTex });
  const jo = P.jaw * 1.6;
  parts.push({ a: H([0, 2.8, -0.9]), b: H([0, 5, -1.2]), r1: 1.9, r2: 1.5, ramp: C.MUZZLE, group: 5 });
  parts.push({ a: H([0, 5.6, -0.8]), r1: 0.75, ramp: C.BLACK, group: 5 });
  parts.push({ a: H([0, 2.6, -2.2]), b: H([0, 4.6, -2.6 - jo]), r1: 1.2, r2: 1, ramp: C.MUZZLE, group: 5 });
  if (P.jaw > 0.3) {
    parts.push({ a: H([0, 3.6, -1.9 - jo * 0.4]), r1: 1.1, ramp: [[40, 10, 12], [40, 10, 12], [80, 20, 24], [120, 40, 40]], group: 5 });
    for (const side of [-1, 1]) parts.push({ a: H([side * 0.7, 5, -1.7]), b: H([side * 0.7, 5, -2.4]), r1: 0.3, ramp: C.BONE, group: 5 }); // crocs
  }
  for (const side of [-1, 1]) {
    parts.push({ a: H([side * 1.3, hr * 0.82, 0.8]), r1: 0.5, ramp: L.glowEyes ? C.GLOW : C.BLACK, group: 5 });
    parts.push({ a: H([side * 2.5, -0.3, 2.6]), r1: 1.25, ramp: F, group: 10 + (side > 0 ? 1 : 0), tex: (p) => (front(p, 0.5) ? up1(C.MUZZLE, Math.min(1, p.shade)) : p.shade) });
  }
  if (L.helm === 'antlers') {
    const R = L.helmRamp;
    if (R !== C.BONE) parts.push({ a: H([0, -0.2, 1.2]), r1: hr * 0.85, ramp: R, group: 15, tex: (p) => (heightOn(p) < 0.25 ? null : p.shade) });
    for (const side of [-1, 1]) {
      const b0 = H([side * 1.6, 0, 3]), b1 = H([side * 3.6, -0.6, 6.4]);
      parts.push({ a: b0, b: b1, r1: 0.6, r2: 0.45, ramp: R === C.IRON ? C.BONE : R, group: 15 });
      parts.push({ a: b1, b: H([side * 5.4, -1.2, 8.6]), r1: 0.45, r2: 0.2, ramp: R === C.IRON ? C.BONE : R, group: 15 });
      parts.push({ a: H([side * 2.8, -0.4, 5]), b: H([side * 3.6, 1.2, 7.2]), r1: 0.4, r2: 0.15, ramp: R === C.IRON ? C.BONE : R, group: 15 });
    }
    if (L.crown) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      parts.push({ a: H([Math.cos(a) * 2.4, Math.sin(a) * 2.4, 2.6 + (i % 2 ? 0 : 0.8)]), r1: 0.6, ramp: C.GOLD, group: 15 });
    }
  }

  applyVariant(parts, P, null);
  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall);
  liftAll(parts, P.lift);
  return parts;
}


// ---- villageois hommes-ours : fourrure, harnais de travail, collier, outil du métier
const BEAR_FURS = [C.FUR, C.FUR_DARK, C.FUR_GRIZZLY];
const BEAR_TOOLS = {
  lumberjack: { kind: 'axe', len: 7, blade: C.IRON }, miner: { kind: 'pickaxe', len: 7, blade: C.IRON },
  farmer: { kind: 'hoe', len: 8, blade: C.IRON }, builder: { kind: 'hammer', len: 4.5, blade: C.IRON }, fisher: { kind: 'rod', len: 12 },
  hunter: { kind: 'spear', len: 8, blade: C.IRON }, herder: { kind: 'staff', len: 8, orb: C.WOOD },
};
export function slaveLook(L) { return Object.assign(L, { harness: false, necklace: false }); }

export function civLook({ age, job, seed }) {
  const r = (k) => hash(seed, k, 41);
  return {
    scale: age === 'child' ? 0.58 : age === 'elder' ? 0.9 : 0.95,
    fur: age === 'elder' ? ramp('#4a4038', '#6e625a', '#948a80', '#bab0a6') : BEAR_FURS[(r(1) * 3) | 0],
    claws: C.BONE,
    harness: age === 'adult' && job !== 'gatherer',
    necklace: job === 'gatherer' || r(2) < 0.3,
    weapon: age === 'adult' ? BEAR_TOOLS[job] || null : null,
  };
}

export const bear = { anims: { ...BEAST_ANIMS, ...WORK_ANIMS }, civLook, slaveLook, looks: LOOKS, headHeight: 36, pose, parts };
