// Gobelin : petit, bossu, grosse tête, longues oreilles et nez crochu, yeux jaunes,
// bras longs. Vif et sournois : coups de dague, bonds, bombes, maléfices.
import { rotZ, add, ik, hash } from '../raster.js';
import { C, TAU, up1, front, heightOn, keyed, applyBlood, applyFall, liftAll, weapon, BEAST_ANIMS, applyVariant, workPose, WORK_ANIMS } from './common.js';

// Apparence par niveau (1 → 8).
export const LOOKS = [
  { // 1 Gobelin des cavernes : pagne, dague rouillée
    scale: 0.8, skin: C.GOBLIN, cloth: C.LEATHER, weapon: { kind: 'dagger', len: 3.5, blade: C.IRON },
  },
  { // 2 Pillard : gilet de cuir, couteau
    scale: 0.84, skin: C.GOBLIN, cloth: C.RUST, vest: C.LEATHER, weapon: { kind: 'dagger', len: 4.5, blade: C.STEEL },
  },
  { // 3 Lancier : capuche, lance
    scale: 0.88, skin: C.GOBLIN, cloth: C.RUST, vest: C.LEATHER, hood: C.RUST, weapon: { kind: 'spear', len: 8, blade: C.IRON },
  },
  { // 4 Bombardier : lunettes, bandoulière de bombes
    scale: 0.9, skin: C.GOBLIN, cloth: C.LEATHER, vest: C.LEATHER, goggles: true, bandolier: true, weapon: { kind: 'dagger', len: 4.5, blade: C.STEEL },
  },
  { // 5 Chef de bande : armure d'os, plumes, cimeterre
    scale: 0.95, skin: C.GOBLIN, cloth: C.RED, bones: true, feathers: C.RED, weapon: { kind: 'scimitar', len: 7, blade: C.STEEL },
  },
  { // 6 Chaman : peau blafarde, masque de crâne, bâton maléfique, cape pourpre
    scale: 0.95, skin: C.GOBLIN_PALE, cloth: C.PURPLE, mask: true, feathers: C.PURPLE, cape: C.PURPLE, weapon: { kind: 'staff', len: 7, orb: C.HEX },
  },
  { // 7 Seigneur gobelin : cuir noir, couronne de fer, deux dagues
    scale: 1, skin: C.GOBLIN, cloth: C.BLACK, armor: C.BLACKSTEEL, crown: C.IRON, cape: C.BLACK, dual: true, weapon: { kind: 'dagger', len: 5, blade: C.STEEL },
  },
  { // 8 Roi gobelin : armure d'or, grande couronne à gemmes, cape royale, lame maudite
    scale: 1.08, skin: C.GOBLIN, cloth: C.ROYAL, armor: C.GOLDARM, crown: C.GOLD, bigCrown: true, cape: C.ROYAL, redEyes: true,
    weapon: { kind: 'scimitar', len: 8.5, blade: C.BLOODGLOW },
  },
];

function basePose() {
  return {
    fL: [-1.5, 0.3, 0], fR: [1.5, -0.3, 0], hL: [-3.4, 2.2, 7.5], hR: [3.8, 2.4, 8.5],
    wd: [0.4, 0.4, 0.82], wdL: [-0.4, 0.4, 0.82],
    bob: 0, lean: 1.6, twist: 0, ear: 0, fall: 0, blood: 0, lift: 0, bomb: 0, orb: 0,
  };
}

const STEP = { fL: [-1.5, 2.4, 0], fR: [1.5, -1.6, 0] };
const STAB_R = { hR: [1.8, 6.5, 9], wd: [0, 1, 0.1], lean: 3.2, twist: 0.35, ...STEP };
const BACK_R = { hR: [3, -1.5, 10], wd: [0.2, 0.6, 0.75], lean: 1, twist: -0.3 };

const WORK_R = { x: 3.4, sh: 11.6, hip: 7.2, reach: 4.5 };

function pose(anim, t) {
  const p = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  const g = basePose();
  const w = WORK_ANIMS[anim] && workPose(anim, t, WORK_R, basePose);
  if (w) return Object.assign(p, w);
  switch (anim) {
    case 'idle':
      p.bob = s * 0.3; p.ear = Math.sin(ph * 2) > 0.7 ? 1 : 0;
      p.hL[2] += s * 0.3; p.hR[2] += c * 0.3; p.twist = s * 0.1;
      return p;
    case 'walk': // pas furtifs et rapides, bien penché
      Object.assign(p, {
        fL: [-1.5, s * 2.6, Math.max(0, c) * 1.4], fR: [1.5, -s * 2.6, Math.max(0, -c) * 1.4],
        hL: [-3.2, -s * 2, 8], hR: [3.2, s * 2 + 1, 8.5], lean: 2.4, bob: (1 - Math.abs(s)) * 0.8 - 0.4, twist: s * 0.15, ear: s * 0.6,
      });
      return p;
    case 'attack': // coup de dague en avant
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.3, p: BACK_R }, { t: 0.5, p: STAB_R }, { t: 0.7, p: STAB_R }, { t: 1, p: g }], t);
    case 'attack2': // entaille horizontale
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { hR: [4.2, 0, 11], wd: [0.8, -0.4, 0.4], twist: -0.5 } },
        { t: 0.6, p: { hR: [-1.5, 5.5, 9], wd: [-0.85, 0.5, 0], twist: 0.6, lean: 2.6, ...STEP } },
        { t: 0.8, p: { hR: [-2, 5, 9], wd: [-0.9, 0.3, -0.1], twist: 0.6, lean: 2.4, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'combo': // frénésie : coups de dague alternés
      return keyed(basePose, [
        { t: 0, p: g }, { t: 0.28, p: STAB_R }, { t: 0.43, p: BACK_R },
        { t: 0.57, p: { hL: [-1.8, 6.5, 9], wdL: [0, 1, 0.1], lean: 3.2, twist: -0.35, ...STEP } },
        { t: 0.71, p: STAB_R }, { t: 0.86, p: BACK_R }, { t: 1, p: g },
      ], t);
    case 'leap': // bond, dague plantée en retombant
      return keyed(basePose, [
        { t: 0, p: { bob: -2, lean: 3.2, hR: [3, 1, 7], fL: [-1.6, 1, 0], fR: [1.6, -1, 0], ear: -1 } },
        { t: 0.35, p: { lift: 8, bob: 0.5, lean: 1, hR: [2.5, 1, 14], wd: [0, 0.2, 1], hL: [-3, 1, 13], fL: [-1.5, 0.5, 2.5], fR: [1.5, -0.5, 2.5], ear: 1 } },
        { t: 0.6, p: { lift: 3, lean: 2.5, hR: [1.5, 5.5, 9], wd: [0, 0.55, -0.83], hL: [-3, 2, 11] } },
        { t: 0.8, p: { lift: 0, bob: -1.5, lean: 3, hR: [1.5, 6, 6], wd: [0, 0.5, -0.86], ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'throw': // lance une bombe de la main gauche
      return keyed(basePose, [
        { t: 0, p: { bomb: 1 } },
        { t: 0.35, p: { hL: [-2.5, -3, 14.5], bomb: 1, lean: 0.5, twist: 0.4 } },
        { t: 0.55, p: { hL: [-2, 5.5, 13], bomb: 0, lean: 2.4, twist: -0.3, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'cast': { // maléfice : orbe pourpre entre les mains
      const up = { hL: [-1.5, 4.5, 12.5], hR: [1.5, 4.5, 13], wd: [0, 0.3, 0.95], orb: 1, lean: 0.5, ear: 1 };
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.4, p: up }, { t: 0.7, p: up }, { t: 1, p: g }], t);
    }
    case 'cheer': { // ricane en sautillant, bras en l'air
      const up = { lift: 4, hL: [-3, 1, 16], hR: [3, 1, 16], wd: [0.2, 0.1, 1], ear: 1, lean: 0.4 };
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.25, p: up }, { t: 0.5, p: { bob: -1 } }, { t: 0.75, p: up }, { t: 1, p: g }], t);
    }
    case 'hurt':
      Object.assign(p, { lean: -0.8, bob: -0.5, ear: -1, hL: [-3, 3, 13], hR: [3.4, 1, 12], fL: [-1.8, 1.2, 0], fR: [1.8, -0.8, 0] });
      return p;
    case 'die':
      Object.assign(p, { fall: t, blood: t > 0.5 ? 1 : 0, ear: -1, hL: [-5, 1.5, 9], hR: [5, 0, 10], fL: [-2, 0, 0], fR: [2, 1, 0], wd: [0.9, 0.2, 0.3] });
      return p;
  }
  return p;
}

function parts(P, L) {
  const parts = [];
  const hipZ = 7.2 + P.bob, lean = P.lean;
  const U = (p) => { const r = rotZ(p, P.twist); return [r[0], r[1] + lean * Math.max(0, r[2] - 7) / 6, r[2] + P.bob]; };
  const S = L.skin, A = L.armor;

  // jambes courtes, grands pieds nus
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 1.5, 0, hipZ], ankle = [f[0], f[1], 0.9 + f[2]];
    const knee = ik(hj, ankle, 3.6, 3.6, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 1.1, r2: 1, ramp: L.cloth === C.LEATHER ? S : L.cloth, group: g });
    parts.push({ a: knee, b: ankle, r1: 0.95, r2: 0.8, ramp: S, group: g });
    parts.push({ a: ankle, b: add(ankle, [0, 2.2, -0.2]), r1: 0.9, r2: 0.65, ramp: A || S, group: g });
  }
  if (L.cape) {
    parts.push({ a: U([0, -1.8, 11.8]), b: [0, -3.6 - lean * 0.4, 2.6 + P.bob], r1: 1.6, r2: 2.7, ramp: L.cape, group: 14,
      tex: (p) => (front(p, 0.2) ? null : p.shade) });
  }
  // pagne + ventre + buste
  parts.push({ a: U([0, 0, 7.6]), b: [0, 0.3 + lean * 0.2, 4.6 + P.bob], r1: 2.2, r2: 2.7, ramp: L.cloth, group: 1,
    tex: (p) => (p.t > 0.85 && hash(p.x, 0, 4) < 0.4 ? null : p.shade) }); // bords effilochés
  parts.push({ a: U([0, 0.9, 8.6]), r1: 2.7, ramp: A || L.vest || S, group: 1,
    tex: (p) => (!A && !L.vest && front(p, 0.5) ? up1(S, p.shade) : p.shade) });
  parts.push({
    a: U([0, 0, 8]), b: U([0, 0.6, 12.2]), r1: 2.3, r2: 2.7, ramp: A || L.vest || S, group: 1,
    tex: (p) => {
      if (L.bandolier && front(p, 0.2) && Math.abs(p.ex / p.r - (p.t - 0.5) * 1.6) < 0.18) return C.LEATHER[Math.max(1, p.shade)];
      if (L.vest && !A && front(p, 0.6) && Math.abs(p.ex) < p.r * 0.25) return S[p.shade]; // gilet ouvert
      if (L.bones && front(p, 0.3) && ((p.t * 5) | 0) % 2 === 0 && Math.abs(p.ex) < p.r * 0.7) return C.BONE[Math.max(1, p.shade)]; // côtes d'os
      if (A && (p.t < 0.12 || p.t > 0.9)) return up1(C.GOLD, p.shade);
      return p.shade;
    },
  });
  if (L.bandolier) for (let i = 0; i < 3; i++) parts.push({ a: U([-1.2 + i * 1.2, 2.4, 9.2 + i * 1.1]), r1: 0.75, ramp: C.BLACK, group: 13 });
  if (L.bones || A) for (const side of [-1, 1]) parts.push({ a: U([side * 2.6, 0.2, 12.2]), r1: 1.35, ramp: A || C.BONE, group: 2 + (side > 0 ? 1 : 0) });

  // bras longs et maigres
  const hands = {};
  for (const side of [-1, 1]) {
    const h = U(side < 0 ? P.hL : P.hR), g = side < 0 ? 6 : 7;
    const sh = U([side * 2.5, 0.4, 11.6]);
    const el = ik(sh, h, 3.5, 3.6, [side * 0.6, -0.6, -0.3]);
    parts.push({ a: sh, b: el, r1: 0.9, r2: 0.8, ramp: S, group: g });
    parts.push({ a: el, b: h, r1: 0.8, r2: 0.7, ramp: S, group: g });
    parts.push({ a: h, r1: 0.85, ramp: S, group: g });
    hands[side] = h;
  }
  weapon(parts, hands[1], P.wd, L.weapon);
  if (L.dual) weapon(parts, hands[-1], P.wdL, L.weapon, 16);
  if (P.bomb > 0.5) {
    const b = add(hands[-1], [0, 0, 1.1]);
    parts.push({ a: b, r1: 1.15, ramp: C.BLACK, group: 13 });
    parts.push({ a: add(b, [0, 0, 1.3]), r1: 0.4, ramp: C.EMBER, group: 13 }); // mèche
  }
  if (P.orb > 0.5) parts.push({ a: add(hands[1], [-1.5, 0.6, 0.4]), r1: 1.4, ramp: C.HEX, group: 17 });

  // tête : grosse, oreilles en pointe, nez crochu, sourire de crocs
  const hr = 3.3, head = U([0, 1.8 + lean * 0.3, 15.6]);
  const H = (v) => add(head, rotZ(v, P.twist));
  parts.push({
    a: head, r1: hr, ramp: S, group: 4,
    tex: (p) => {
      const hs = heightOn(p);
      if (front(p, 0.35) && hs > -0.6 && hs < -0.32 && Math.abs(p.ex) < p.r * 0.55) return hash(p.x, p.y, 9) < 0.3 ? C.BONE[3] : [26, 10, 8]; // rictus
      if (L.mask && front(p, 0.1)) return C.BONE[Math.min(3, p.shade + (hs > 0.1 ? 1 : 0))];
      return p.shade;
    },
  });
  const eyes = L.redEyes ? C.REDEYE : C.EMBER;
  for (const side of [-1, 1]) parts.push({ a: H([side * 1.25, hr * 0.86, 0.5]), r1: 0.62, ramp: L.mask ? C.REDEYE : eyes, group: 5 });
  parts.push({ a: H([0, hr * 0.94, -0.2]), b: H([0, hr * 1.45, -1.1]), r1: 0.95, r2: 0.5, ramp: S, group: 5 }); // nez
  for (const side of [-1, 1]) {
    const e = P.ear;
    parts.push({ a: H([side * 2.7, 0.2, 0.6]), b: H([side * (6 - Math.min(0, e)), -1 - e * 0.3, 2 + e * 0.8]), r1: 1.15, r2: 0.3, ramp: S, group: 10 + (side > 0 ? 1 : 0),
      tex: (p) => (front(p, 0.3) && p.t > 0.25 ? Math.max(0, p.shade - 1) : p.shade) });
  }
  if (L.hood) parts.push({ a: H([0, -0.6, 0.7]), r1: hr + 0.45, ramp: L.hood, group: 14, tex: (p) => (front(p, 0.05) ? null : p.shade) });
  if (L.goggles) {
    for (const side of [-1, 1]) parts.push({ a: H([side * 1.3, hr * 0.75, 1.9]), r1: 0.8, ramp: C.GOLD, group: 15, tex: (p) => (Math.hypot(p.ex, p.ey) / p.r < 0.55 ? [120, 200, 220] : p.shade) });
  }
  if (L.feathers) {
    for (let i = -1; i <= 1; i++) parts.push({ a: H([i * 0.9, -0.8, hr * 0.8]), b: H([i * 2.2, -2.6, hr * 0.8 + 4.2 - Math.abs(i)]), r1: 0.55, r2: 0.25, ramp: i ? L.feathers : C.GOLD, group: 15 });
  }
  if (L.crown) {
    const n = L.bigCrown ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, top = i % 2 === 0;
      parts.push({ a: H([Math.cos(a) * 2.2, Math.sin(a) * 2.2, hr * 0.85 + (top ? 1.2 : 0.3)]), r1: top ? 0.7 : 0.55, ramp: L.crown, group: 15,
        tex: L.bigCrown && top ? (p) => (heightOn(p) > 0.3 ? C.LACQ[3] : p.shade) : undefined });
    }
  }

  applyVariant(parts, P, C.BLACK);
  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall * 0.85);
  liftAll(parts, P.lift);
  return parts;
}


// ---- villageois gobelins : pagne, gilet, capuche, outil du métier
const GOB_CLOTH = [C.LEATHER, C.RUST, C.BROWN || C.LEATHER];
const GOB_TOOLS = {
  lumberjack: { kind: 'axe', len: 4.5, blade: C.IRON }, miner: { kind: 'pickaxe', len: 4.5, blade: C.IRON },
  farmer: { kind: 'hoe', len: 5, blade: C.IRON }, builder: { kind: 'hammer', len: 3, blade: C.IRON }, fisher: { kind: 'rod', len: 8 },
  hunter: { kind: 'spear', len: 8, blade: C.IRON }, herder: { kind: 'staff', len: 8, orb: C.WOOD },
};
export function slaveLook(L) { return Object.assign(L, { cloth: C.RAGS, vest: null, hood: null }); }

export function civLook({ sex, age, job, seed }) {
  const r = (k) => hash(seed, k, 31);
  return {
    scale: age === 'child' ? 0.56 : age === 'elder' ? 0.74 : 0.78,
    skin: age === 'elder' ? C.GOBLIN_PALE : C.GOBLIN,
    cloth: GOB_CLOTH[(r(1) * 3) | 0],
    vest: age === 'adult' && r(2) < 0.5 ? C.LEATHER : null,
    hood: job === 'gatherer' || (sex === 'female' && r(3) < 0.4) ? C.RUST : null,
    weapon: age === 'adult' ? GOB_TOOLS[job] || null : age === 'elder' ? { kind: 'cane' } : null,
  };
}

export const goblin = { anims: { ...BEAST_ANIMS, ...WORK_ANIMS }, civLook, slaveLook, looks: LOOKS, headHeight: 24, pose, parts };
