// Orc : massif et voûté, épaules énormes, mâchoire prognathe à défenses, petite tête
// enfoncée. Brutal : coups écrasants, cris de guerre, piétinement, haches lancées.
import { rotZ, add, ik, hash } from '../raster.js';
import { C, TAU, up1, front, heightOn, keyed, applyBlood, applyFall, liftAll, weapon, BEAST_ANIMS, applyVariant, workPose, WORK_ANIMS } from './common.js';

// Apparence par niveau (1 → 8).
export const LOOKS = [
  { // 1 Grunt : torse nu, gourdin
    scale: 1.12, skin: C.ORC, cloth: C.LEATHER, weapon: { kind: 'club', len: 7 },
  },
  { // 2 Brute : brassards de cuir, hache, chignon
    scale: 1.16, skin: C.ORC, cloth: C.LEATHER, bracers: C.LEATHER, topknot: true, weapon: { kind: 'axe', len: 7, blade: C.IRON },
  },
  { // 3 Guerrier : épaulières de fer, couperet
    scale: 1.2, skin: C.ORC, cloth: C.RUST, bracers: C.IRON, pads: C.IRON, topknot: true, weapon: { kind: 'cleaver', len: 6.5, blade: C.STEEL },
  },
  { // 4 Berserker : peintures de guerre, col de fourrure, gourdin clouté
    scale: 1.24, skin: C.ORC, cloth: C.RUST, bracers: C.LEATHER, paint: true, furCollar: C.FUR, topknot: true, weapon: { kind: 'club', len: 8, spikes: true },
  },
  { // 5 Chef de guerre : casque à cornes, épaulières à pointes, cape de fourrure, grande hache
    scale: 1.3, skin: C.ORC, cloth: C.BLACK, bracers: C.IRON, pads: C.IRON, spikes: true, helm: C.IRON, cape: C.FUR, twoHand: true,
    weapon: { kind: 'greataxe', len: 8, blade: C.IRON },
  },
  { // 6 Écorcheur : peau cendrée, armure noire, trophées de crânes, énorme couperet
    scale: 1.34, skin: C.ORC_ASH, cloth: C.BLACK, armor: C.BLACKSTEEL, bracers: C.BLACKSTEEL, pads: C.BLACKSTEEL, spikes: true, helm: C.BLACKSTEEL,
    skulls: true, cape: C.FUR_DARK, weapon: { kind: 'cleaver', len: 8.5, blade: C.STEEL },
  },
  { // 7 Seigneur de guerre : armure noire liserée d'or, grandes cornes, cape rouge, grande hache
    scale: 1.4, skin: C.ORC, cloth: C.BLACK, armor: C.BLACKSTEEL, trims: C.GOLD, bracers: C.BLACKSTEEL, pads: C.BLACKSTEEL, spikes: true,
    helm: C.BLACKSTEEL, bigHorns: true, skulls: true, cape: C.LACQ, twoHand: true, weapon: { kind: 'greataxe', len: 9, blade: C.STEEL },
  },
  { // 8 Fléau : armure noire aux veines de sang, yeux rouges, couronne de pointes, hache maudite
    scale: 1.46, skin: C.ORC_ASH, cloth: C.BLACK, armor: C.BLACKSTEEL, trims: C.LACQ, bracers: C.BLACKSTEEL, pads: C.BLACKSTEEL, spikes: true,
    helm: C.BLACKSTEEL, bigHorns: true, spikeCrown: true, skulls: true, paint: true, redEyes: true, cape: C.ROYAL, twoHand: true, // liserés de sang
    weapon: { kind: 'greataxe', len: 10, blade: C.BLOODGLOW },
  },
];

function basePose() {
  return {
    fL: [-2.4, 0.4, 0], fR: [2.4, -0.4, 0], hL: [-4.6, 2, 10], hR: [4.2, 3.4, 10], wd: [-0.5, 0.3, 0.82], // arme tenue en travers, prête à frapper
    bob: 0, lean: 1.2, twist: 0, headUp: 0, jaw: 0, free: 0, noWeapon: 0, fall: 0, blood: 0, lift: 0,
  };
}

const STEP = { fL: [-2.4, 3, 0], fR: [2.4, -2.2, 0] };
const WINDUP = { hR: [2.5, -1.5, 24], wd: [0, -0.5, 0.86], lean: -0.6, twist: -0.25, fR: [2.4, -1.6, 0], jaw: 0.5 };
const SMASH = { hR: [1.8, 7.5, 8], wd: [0, 0.75, -0.65], lean: 3, twist: 0.3, bob: -1, jaw: 1, ...STEP };

const WORK_R = { x: 4.8, sh: 17, hip: 10, reach: 6.5 };

function pose(anim, t) {
  const p = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  const g = basePose();
  const w = WORK_ANIMS[anim] && workPose(anim, t, WORK_R, basePose);
  if (w) return Object.assign(p, w);
  switch (anim) {
    case 'idle': // respiration lourde
      p.bob = s * 0.4; p.hL[2] += s * 0.3; p.hR[2] += s * 0.3; p.wd = [-0.5 + s * 0.04, 0.3, 0.82];
      return p;
    case 'walk': // pas lourds, épaules qui roulent
      Object.assign(p, {
        fL: [-2.4, s * 3.2, Math.max(0, c) * 1.6], fR: [2.4, -s * 3.2, Math.max(0, -c) * 1.6],
        hL: [-4.6, -s * 2, 10.5], hR: [4.2, 3.4 + s * 0.8, 10.4], lean: 1.6, twist: s * 0.18, bob: (1 - Math.abs(s)) - 0.5,
      });
      return p;
    case 'attack': // coup écrasant de haut en bas
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.35, p: WINDUP }, { t: 0.55, p: SMASH }, { t: 0.75, p: SMASH }, { t: 1, p: g }], t);
    case 'attack2': // grand balayage
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { hR: [6, -0.5, 15], wd: [0.8, -0.5, 0.3], twist: -0.6, jaw: 0.4 } },
        { t: 0.6, p: { hR: [-2.5, 6.5, 12], wd: [-0.85, 0.5, 0], twist: 0.7, lean: 2.2, jaw: 1, ...STEP } },
        { t: 0.8, p: { hR: [-3, 6, 11.5], wd: [-0.9, 0.3, -0.1], twist: 0.7, lean: 2, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'combo': // fendre puis balayer
      return keyed(basePose, [
        { t: 0, p: g }, { t: 0.2, p: WINDUP }, { t: 0.43, p: SMASH },
        { t: 0.57, p: { hR: [-2, 5, 16], wd: [-0.6, 0.3, 0.7], twist: 0.5, lean: 1.4, ...STEP } },
        { t: 0.71, p: { hR: [5.5, 6.5, 12], wd: [0.85, 0.5, 0], twist: -0.5, lean: 2, jaw: 1, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'cast': { // cri de guerre : bras écartés, puis il se frappe le torse
      const wide = { hL: [-6.5, 1.5, 17], hR: [6.5, 1.5, 17.5], wd: [0.4, 0, 0.9], headUp: 1, jaw: 1, lean: -0.8, free: 1 };
      const beat = { hL: [-1.8, 3.8, 16], hR: [1.8, 3.8, 16.5], wd: [0.3, 0.3, 0.9], headUp: 1, jaw: 1, lean: -0.4, free: 1 };
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.25, p: wide }, { t: 0.45, p: beat }, { t: 0.6, p: wide }, { t: 0.8, p: beat }, { t: 1, p: g }], t);
    }
    case 'special': // piétinement : genou levé puis il écrase le sol
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { fR: [2.4, 1, 7.5], lean: -0.6, bob: 1, hL: [-6.5, 1, 15], hR: [6.5, 1, 15], free: 1, jaw: 0.5, headUp: 0.5 } },
        { t: 0.57, p: { fR: [2.4, 1.5, 0], lean: 2.6, bob: -2.2, hL: [-5, 4, 7], hR: [5, 4, 7], free: 1, jaw: 1 } },
        { t: 0.8, p: { fR: [2.4, 1.5, 0], lean: 2.4, bob: -2, hL: [-5, 4, 7], hR: [5, 4, 7], free: 1, jaw: 1 } },
        { t: 1, p: g },
      ], t);
    case 'throw': // lance sa hache
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { hR: [3, -3, 19], wd: [0.2, -0.4, 0.9], twist: -0.5, lean: -0.4, jaw: 0.5 } },
        { t: 0.5, p: { hR: [2, 6, 15], wd: [0, 0.8, 0.3], twist: 0.4, lean: 2, noWeapon: 1, jaw: 1, ...STEP } },
        { t: 0.85, p: { noWeapon: 1 } },
        { t: 1, p: g },
      ], t);
    case 'spin': // tourbillon, hache tendue
      Object.assign(p, { twist: t * TAU, hR: [6.2, 1.5, 13], wd: [0.95, 0.2, 0.05], bob: -1, lean: 0.8, fL: [-3, 0.5, 0], fR: [3, -0.5, 0], jaw: 1 });
      return p;
    case 'charge': // ruée tête baissée, épaule en avant
      Object.assign(p, {
        lean: 4, bob: -1, twist: -0.25, hR: [4.6, -1.5, 11], wd: [0.3, -0.6, 0.7], hL: [-3, 5, 14], free: 1, jaw: 1, headUp: -0.5,
        fL: [-2.4, s * 4.4, Math.max(0, c) * 2.4], fR: [2.4, -s * 4.4, Math.max(0, -c) * 2.4],
      });
      return p;
    case 'cheer': { // rugit, bras levés, en se frappant le torse
      const up = { hL: [-5, 1, 23], hR: [5, 1, 23.5], wd: [0.2, 0.1, 1], headUp: 1.2, jaw: 1, free: 1, lean: -0.6 };
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.3, p: up }, { t: 0.5, p: { ...up, lift: 2 } }, { t: 0.75, p: up }, { t: 1, p: g }], t);
    }
    case 'hurt':
      Object.assign(p, { lean: -1.2, bob: -0.5, jaw: 0.8, hL: [-5, 3, 14], hR: [5, 1, 13], fL: [-2.6, 1.5, 0], fR: [2.6, -1, 0], free: 1 });
      return p;
    case 'die':
      Object.assign(p, { fall: t, blood: t > 0.5 ? 1 : 0, jaw: 1, hL: [-7, 1.5, 11], hR: [7, 0, 12], fL: [-3, 0, 0], fR: [2.8, 1, 0], wd: [0.9, 0.2, 0.3], free: 1 });
      return p;
  }
  return p;
}

function parts(P, L) {
  const parts = [];
  const hipZ = 10 + P.bob, lean = P.lean;
  const U = (p) => { const r = rotZ(p, P.twist); return [r[0], r[1] + lean * Math.max(0, r[2] - 10) / 8, r[2] + P.bob]; };
  const S = L.skin, A = L.armor;
  const trim = (R) => (p) => (L.trims && (p.t < 0.1 || p.t > 0.9) ? up1(L.trims, p.shade) : p.shade);

  // jambes épaisses, bottes
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 2.3, 0, hipZ], ankle = [f[0], f[1], 1.2 + f[2]];
    const knee = ik(hj, ankle, 5, 4.8, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 2.2, r2: 2, ramp: L.cloth, group: g });
    parts.push({ a: knee, b: ankle, r1: 2, r2: 1.7, ramp: A || S, group: g, tex: trim(A) });
    parts.push({ a: ankle, b: add(ankle, [0, 2.4, -0.3]), r1: 1.45, r2: 1.2, ramp: A || C.LEATHER, group: g });
  }
  if (L.cape) {
    parts.push({ a: U([0, -3, 18]), b: [0, -3.6 - lean * 0.2, 4.6 + P.bob], r1: 1.9, r2: 2.5, ramp: L.cape, group: 14,
      tex: (p) => (front(p, 0.2) ? null : p.shade) });
  }
  // bassin, pagne, buste massif
  parts.push({ a: [0, 0, hipZ], r1: 3.3, ramp: L.cloth, group: 1 });
  parts.push({ a: U([0, 2.4, 10]), b: [0, 2.8 + lean * 0.2, 5.4 + P.bob], r1: 1.7, r2: 1.4, ramp: L.cloth, group: 1 });
  parts.push({
    a: U([0, 0, 10.5]), b: U([0, 0.8, 18]), r1: 3.6, r2: 4.8, ramp: A || S, group: 1,
    tex: (p) => {
      if (Math.abs(p.t - 0.04) < 0.07) return C.LEATHER[Math.max(1, p.shade)]; // ceinture
      if (L.paint && !A && front(p, 0.3) && Math.abs(Math.abs(p.ex / p.r) - 0.35) < 0.08) return C.RED[Math.max(1, p.shade)]; // peintures
      if (A && (p.t > 0.9 || (front(p, 0.5) && Math.abs(p.ex) < p.r * 0.1))) return L.trims ? up1(L.trims, p.shade) : p.shade;
      if (!A && front(p, 0.55) && p.t > 0.55 && Math.abs(p.ex) < p.r * 0.06) return Math.max(0, p.shade - 1); // pectoraux
      return p.shade;
    },
  });
  if (L.skulls) for (const side of [-1, 1]) parts.push({ a: U([side * 2.4, 3.2, 10.8]), r1: 0.95, ramp: C.BONE, group: 13 });
  if (L.furCollar) for (let i = -2; i <= 2; i++) parts.push({ a: U([i * 1.6, -0.8 + Math.abs(i) * 0.2, 18.6]), r1: 1.6, ramp: L.furCollar, group: 2 });
  if (L.pads) {
    for (const side of [-1, 1]) {
      const pad = U([side * 4.6, 0, 18.3]);
      parts.push({ a: pad, r1: 2.3, ramp: L.pads, group: 2 + (side > 0 ? 1 : 0), tex: (p) => (L.trims && heightOn(p) < -0.4 ? up1(L.trims, p.shade) : p.shade) });
      if (L.spikes) for (let i = 0; i < 2; i++) parts.push({ a: add(pad, [side * 0.6, -0.6 + i * 1.4, 1.6]), b: add(pad, [side * 1.4, -0.6 + i * 1.4, 4]), r1: 0.6, r2: 0.15, ramp: C.BONE, group: 2 + (side > 0 ? 1 : 0) });
    }
  }

  // bras énormes (à deux mains : la main gauche suit le manche)
  const d = P.wd, dl = Math.hypot(...d), dir = d.map((v) => v / dl);
  const hR = U(P.hR), hL = L.twoHand && !P.free && !P.noWeapon ? add(hR, dir.map((v) => v * -2.6)) : U(P.hL);
  for (const side of [-1, 1]) {
    const h = side < 0 ? hL : hR, g = side < 0 ? 6 : 7;
    const sh = U([side * 4.4, 0.3, 17]);
    const el = ik(sh, h, 5, 4.8, [side * 0.6, -0.5, -0.4]);
    parts.push({ a: sh, b: el, r1: 2, r2: 1.8, ramp: S, group: g });
    parts.push({ a: el, b: h, r1: 1.8, r2: 1.6, ramp: L.bracers ? S : S, group: g,
      tex: L.bracers ? (p) => (p.t > 0.45 ? L.bracers[Math.max(1, p.shade)] : p.shade) : undefined });
    parts.push({ a: h, r1: 1.6, ramp: S, group: g });
  }
  if (!(P.noWeapon > 0.5)) weapon(parts, hR, dir, L.weapon);

  // tête : enfoncée, mâchoire en avant, défenses
  const hr = 2.9, head = U([0, 2.4 + lean * 0.2 - P.headUp * 0.6, 19.6 + P.headUp * 0.8]);
  const H = (v) => add(head, rotZ(v, P.twist));
  parts.push({
    a: head, r1: hr, ramp: S, group: 4,
    tex: (p) => {
      const hs = heightOn(p);
      if (front(p, 0.4) && hs > 0.12 && hs < 0.34) return Math.max(0, p.shade - 1); // arcade sourcilière
      if (L.paint && front(p, 0.3) && Math.abs(p.ex) < p.r * 0.12 && hs > -0.2) return C.RED[2];
      return p.shade;
    },
  });
  const jo = P.jaw * 1.2;
  parts.push({ a: H([0, 1.5, -1.5 - jo]), r1: 2.3, ramp: S, group: 4 });
  if (P.jaw > 0.3) parts.push({ a: H([0, 2.2, -1 - jo * 0.4]), r1: 1.3, ramp: [[24, 8, 8], [24, 8, 8], [40, 12, 12], [60, 20, 20]], group: 5 });
  for (const side of [-1, 1]) {
    parts.push({ a: H([side * 1.1, 2.6, -1.6 - jo]), b: H([side * 1.4, 3.1, 0.3 - jo * 0.6]), r1: 0.5, r2: 0.28, ramp: C.BONE, group: 5 }); // défenses
    parts.push({ a: H([side * 1, hr * 0.86, 0.55]), r1: 0.48, ramp: L.redEyes ? C.REDEYE : C.EMBER, group: 5 });
    parts.push({ a: H([side * 2.6, -0.2, 0.5]), b: H([side * 3.7, -1.4, 1.4]), r1: 0.7, r2: 0.3, ramp: S, group: 10 + (side > 0 ? 1 : 0) });
  }
  if (L.topknot && !L.helm) parts.push({ a: H([0, -1, 2.6]), b: H([0, -3.4, 4]), r1: 0.9, r2: 0.5, ramp: C.BLACK, group: 15 });
  if (L.helm) {
    parts.push({ a: H([0, -0.2, 0.9]), r1: hr + 0.35, ramp: L.helm, group: 15, tex: (p) => (front(p, 0.2) && heightOn(p) < 0.3 ? null : p.shade) });
    const k = L.bigHorns ? 1.5 : 1;
    for (const side of [-1, 1]) {
      parts.push({ a: H([side * 2.4, 0, 1.6]), b: H([side * 4.2 * k, 0.6, 2.6 * k]), r1: 0.9, r2: 0.6, ramp: C.BONE, group: 15 });
      parts.push({ a: H([side * 4.2 * k, 0.6, 2.6 * k]), b: H([side * 4.4 * k, 1.6, 4.6 * k]), r1: 0.6, r2: 0.2, ramp: C.BONE, group: 15 });
    }
    if (L.spikeCrown) for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.15 + i * 0.175);
      parts.push({ a: H([Math.cos(a) * 2, -Math.sin(a) * 0.6, 2.6]), b: H([Math.cos(a) * 2.4, -Math.sin(a) * 0.8, 5.2]), r1: 0.55, r2: 0.1, ramp: L.helm, group: 15 });
    }
  }

  applyVariant(parts, P, C.BLACK);
  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall);
  liftAll(parts, P.lift);
  return parts;
}


// ---- villageois orcs : torse nu ou gilet de cuir, chignon, outil du métier
const ORC_TOOLS = {
  lumberjack: { kind: 'axe', len: 7, blade: C.IRON }, miner: { kind: 'pickaxe', len: 7, blade: C.IRON },
  farmer: { kind: 'hoe', len: 8, blade: C.IRON }, builder: { kind: 'hammer', len: 4.5, blade: C.IRON }, fisher: { kind: 'rod', len: 12 },
  hunter: { kind: 'spear', len: 8, blade: C.IRON }, herder: { kind: 'staff', len: 8, orb: C.WOOD },
};
export function slaveLook(L) { return Object.assign(L, { cloth: C.RAGS, bracers: null, topknot: false }); }

export function civLook({ sex, age, job, seed }) {
  const r = (k) => hash(seed, k, 37);
  return {
    scale: age === 'child' ? 0.7 : age === 'elder' ? 1.02 : 1.08,
    skin: age === 'elder' ? C.ORC_ASH : C.ORC,
    cloth: r(1) < 0.5 ? C.LEATHER : C.RUST,
    bracers: age === 'adult' && r(2) < 0.4 ? C.LEATHER : null,
    topknot: sex === 'male' && age !== 'child',
    twoHand: ['lumberjack', 'miner', 'farmer', 'fisher'].includes(job),
    weapon: age === 'adult' ? ORC_TOOLS[job] || null : age === 'elder' ? { kind: 'cane' } : null,
  };
}

export const orc = { anims: { ...BEAST_ANIMS, ...WORK_ANIMS }, civLook, slaveLook, looks: LOOKS, headHeight: 31, pose, parts };
