// Villageois humains (port des habitants de BRAINLESS) : hommes, femmes, enfants, anciens,
// avec leur métier (outil, tenue). Cultures : 'west' (Royaume), 'east' (Shogunat), 'rome' (Empire
// romain : tuniques à clavi, stola, sandales) et 'ottoman' (chalvar, ceinture, turban, voile).
import { rotZ, add, ik, hash, ramp } from '../raster.js';
import { C, TAU, front, heightOn, keyed, applyBlood, applyFall, liftAll, weapon, applyVariant, workPose, HUMAN_ANIMS, WORK_ANIMS } from './common.js';

const SKINS = [ramp('#7a4632', '#b5714f', '#e0a27a', '#f6c9a0'), ramp('#4a2a1c', '#7a4a30', '#a56a45', '#c98b5e'), ramp('#8a5a40', '#c08a64', '#e8b890', '#fad8b8')];
const HAIRS = [ramp('#24140c', '#3e2414', '#5e3a20', '#80522e'), ramp('#7a5a1c', '#b08a30', '#d8b44e', '#f0d77a'), ramp('#5a1e0e', '#8a3418', '#b4522a', '#d8763e'), ramp('#0e0e14', '#1c1c26', '#2c2c3a', '#44445a')];
const GREY = ramp('#5a5a62', '#8a8a92', '#b8b8c0', '#e2e2e8');
const GREEN = ramp('#22361c', '#3b5a2c', '#567d3a', '#7aa452');
const BROWN = ramp('#2e1c10', '#4e3220', '#6e4a2e', '#8e6440');
const TEAL = ramp('#163a3a', '#245858', '#357a74', '#52a094');
const OCHRE = ramp('#4a3010', '#7a5420', '#a87a34', '#d0a050');
const MAROON = ramp('#3a1018', '#622030', '#8a3442', '#b0505c');
const KIMONO = [C.INDIGO, ramp('#3a1a1a', '#6a2a26', '#94403a', '#c06050'), TEAL, ramp('#2a2a1a', '#4a4a2c', '#6a6a40', '#90905a')];
const TERRA = ramp('#4a2014', '#7a3a22', '#a85a36', '#d0805a');
const SKY = ramp('#2a3e56', '#466a8a', '#6a94b4', '#9cc0d8');
const CHECK = ramp('#3a0a10', '#7a1620', '#b02a30', '#d85a58');

const TOOLS = {
  lumberjack: { kind: 'axe', len: 6, blade: C.IRON },
  miner: { kind: 'pickaxe', len: 6, blade: C.IRON },
  farmer: { kind: 'hoe', len: 7, blade: C.IRON },
  builder: { kind: 'hammer', len: 3.5, blade: C.IRON },
  fisher: { kind: 'rod', len: 11 },
  hunter: { kind: 'spear', len: 8, blade: C.IRON },
  herder: { kind: 'staff', len: 8, orb: C.WOOD },
  gatherer: null,
};

const pick = (arr, seed, k) => arr[(hash(seed, k, 17) * arr.length) | 0];

// Apparence d'un villageois. who = { sex, age: 'child'|'adult'|'elder', job, seed, culture }
// Esclave : toile de sac, pieds nus, ni chapeau ni parure ; il garde l'outil du travail forcé.
export function slaveLook(L) {
  Object.assign(L, { top: C.RAGS, legs: C.RAGS_DARK, shoe: L.skin, dress: null, apron: null, scarf: null, hat: null, headband: false, obi: false, checks: false, bun: false });
  return L;
}

export function civLook(who) {
  const { sex, age, job, seed, culture } = who;
  const east = culture === 'east', rome = culture === 'rome', ott = culture === 'ottoman', fem = sex === 'female';
  const skin = pick(SKINS, seed, 1);
  const L = {
    scale: age === 'child' ? 0.66 : fem ? 0.95 : 1,
    head: age === 'child' ? 3.7 : 3.1,
    skin,
    hair: age === 'elder' ? GREY : pick(HAIRS, seed, 2),
    legs: east ? C.INDIGO : rome ? skin : ott ? pick([C.CREAM, C.INDIGO, MAROON, TEAL], seed, 9) : BROWN,
    shoe: east ? C.STRAW : rome ? C.LEATHER : ott ? pick([C.RED, OCHRE], seed, 10) : C.SHOE,
    top: east ? pick(KIMONO, seed, 3) : rome ? pick([C.CREAM, C.CREAM, OCHRE, TERRA, SKY], seed, 3) : ott ? pick([TEAL, MAROON, C.INDIGO, GREEN, OCHRE], seed, 3) : pick([GREEN, BROWN, C.CREAM, TEAL, OCHRE, MAROON], seed, 3),
    weapon: age === 'adult' ? TOOLS[job] || null : age === 'elder' ? { kind: 'cane' } : null,
    twoHand: ['lumberjack', 'miner', 'farmer', 'fisher'].includes(job),
    bent: age === 'elder' ? 1.6 : 0,
    culture,
  };
  if (rome) {
    // tunique à bandes (clavi) ; la femme porte la stola longue et parfois la palla sur la tête
    L.clavi = pick([C.RED, MAROON, C.INDIGO], seed, 11);
    if (fem && age !== 'child') { L.dress = pick([C.CREAM, TEAL, MAROON, C.RED, SKY], seed, 4); L.scarf = hash(seed, 5, 1) < 0.5 ? pick([C.CREAM, TERRA, C.INDIGO], seed, 6) : null; }
    else { L.dress = L.top; L.short = true; }
    if (job === 'farmer' || job === 'fisher' || job === 'herder') L.hat = 'straw';
    else if (job === 'builder') L.apron = C.LEATHER;
  } else if (ott) {
    // chalvar, large ceinture de tissu ; turban pour les hommes, voile pour les femmes
    L.sash = pick([C.RED, C.CREAM, OCHRE, GREEN], seed, 12);
    if (fem && age !== 'child') { L.dress = pick([C.RED, MAROON, TEAL, C.INDIGO, SKY], seed, 4); L.scarf = pick([C.CREAM, C.RED, TEAL, OCHRE], seed, 6); }
    else if (age === 'elder') L.dress = L.top;
    if (!fem && age !== 'child') L.hat = job === 'miner' || job === 'builder' || job === 'lumberjack' ? null : 'turban';
    if (!fem && age !== 'child') L.headband = !L.hat;
  } else if (fem && age !== 'child') {
    L.dress = east ? L.top : pick([C.RED, MAROON, TEAL, C.INDIGO], seed, 4);
    if (!east) { L.top = C.CREAM; L.apron = C.CREAM; L.scarf = hash(seed, 5, 1) < 0.5 ? pick([C.RED, TEAL, OCHRE], seed, 6) : null; }
    else L.bun = true;
  }
  if (!fem && age === 'elder') L.beard = GREY;
  if (!fem && age === 'adult' && hash(seed, 7, 1) < (ott ? 0.7 : rome ? 0.15 : 0.3)) L.beard = L.hair;
  if (east) {
    if (job === 'farmer' || job === 'fisher' || job === 'gatherer') L.hat = 'kasa';
    else if (job === 'builder' || job === 'miner' || job === 'lumberjack') L.headband = true;
    L.obi = true;
  } else if (!rome && !ott) {
    if (job === 'farmer' || job === 'fisher') L.hat = 'straw';
    else if (job === 'miner') L.hat = 'cap';
    else if (job === 'lumberjack') L.checks = true;
    else if (job === 'builder') L.apron = C.LEATHER;
  }
  // marchand : habit de belle couleur, écharpe dorée, chapeau de voyage
  if (job === 'merchant' && age === 'adult') {
    if (!fem) L.top = pick([MAROON, TEAL, C.INDIGO], seed, 8);
    L.scarf = C.GOLD || OCHRE;
    L.hat = east ? 'kasa' : ott ? 'turban' : 'cap';
  }
  return L;
}

const R = { x: 4.4, sh: 16.5, hip: 11, reach: 6 };

function basePose() {
  return {
    fL: [-1.9, 0, 0], fR: [1.9, 0, 0], hL: [-4.4, 0.3, 8.6], hR: [4.4, 0.3, 8.6],
    bob: 0, lean: 0, twist: 0, fall: 0, blood: 0, lift: 0, free: 0, hem: 0, wd: [0.2, 0.5, 0.84],
  };
}

function pose(anim, t) {
  const p = basePose(), g = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  const w = WORK_ANIMS[anim] && workPose(anim, t, R, basePose);
  if (w) return Object.assign(p, w);
  switch (anim) {
    case 'idle':
      p.bob = s * 0.25; p.hL[2] += s * 0.25; p.hR[2] += s * 0.25;
      return p;
    case 'walk':
      Object.assign(p, {
        fL: [-1.9, s * 3, Math.max(0, c) * 1.3], fR: [1.9, -s * 3, Math.max(0, -c) * 1.3],
        hL: [-4.2, -s * 2.4, 8.8], hR: [4.2, s * 2.4, 8.8], bob: (1 - Math.abs(s)) * 0.6 - 0.3, twist: s * 0.12, lean: 0.4, hem: s,
      });
      return p;
    case 'attack': // il se défend comme il peut, avec son outil ou ses poings
    case 'attack2':
    case 'combo':
      return Object.assign(p, workPose('chop', t, R, basePose));
    case 'cheer': // il salue, la main levée
    case 'cast':
      Object.assign(p, { hR: [5 + Math.sin(ph * 2) * 1.6, 1.2, 21.5], twist: 0.1, bob: Math.abs(s) * 0.3, free: 1 });
      return p;
    case 'hurt':
      Object.assign(p, { lean: -1.6, bob: -0.4, hR: [5, -0.5, 14], hL: [-4.6, 1, 13], fL: [-2.2, 1.5, 0], fR: [2.2, -1, 0] });
      return p;
    case 'die':
      Object.assign(p, { fall: t, blood: t > 0.5 ? 1 : 0, hL: [-6.5, 1.5, 11], hR: [6.5, 0, 12], fL: [-2.6, 0, 0], fR: [2.4, 1, 0] });
      return p;
  }
  return p;
}

function parts(P, L) {
  const parts = [];
  const hipZ = 11 + P.bob, lean = P.lean + (L.bent || 0);
  const U = (p) => { const r = rotZ(p, P.twist); return [r[0], r[1] + lean * Math.max(0, r[2] - 11) / 9, r[2] + P.bob]; };

  // jambes et chaussures
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 1.9, 0, hipZ], ankle = [f[0], f[1], 1.2 + f[2]];
    const knee = ik(hj, ankle, 5.4, 5.2, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 1.75, r2: 1.5, ramp: L.legs, group: g });
    parts.push({ a: knee, b: ankle, r1: 1.45, r2: 1.25, ramp: L.legs, group: g });
    parts.push({ a: ankle, b: add(ankle, [0, 2, -0.3]), r1: 1.15, r2: 1, ramp: L.shoe, group: g });
  }
  // bassin + buste
  parts.push({ a: [0, 0, hipZ], r1: 2.7, ramp: L.dress || L.legs, group: 1 });
  parts.push({
    a: U([0, 0, 11]), b: U([0, 0, 17.6]), r1: 3, r2: 3.5, ramp: L.top, group: 1,
    tex: (p) => {
      if (L.apron && front(p, 0.45) && Math.abs(p.ex) < p.r * 0.5) return L.apron[Math.min(3, p.shade + 1)];
      if (L.checks && ((((p.x >> 1) + (p.y >> 1)) & 1) === 0)) return CHECK[p.shade]; // chemise à carreaux
      if (L.obi && Math.abs(p.t - 0.12) < 0.09) return C.CREAM[Math.max(1, p.shade)];
      if (L.sash && p.t < 0.24) return L.sash[p.shade];                                                      // ceinture ottomane
      if (L.clavi && front(p, 0.3) && Math.abs(Math.abs(p.ex / p.r) - 0.36) < 0.08) return L.clavi[p.shade]; // clavi romains
      if (L.culture === 'east' && front(p, 0.5) && Math.abs(p.ex / p.r + (p.t - 0.7) * 0.8) < 0.08) return Math.max(0, p.shade - 1); // col croisé du kimono
      if (Math.abs(p.t - 0.05) < 0.08 && !L.obi && !L.sash) return BROWN[Math.max(1, p.shade)];
      return p.shade;
    },
  });
  if (L.dress) {
    const hem = P.hem || 0;
    parts.push({ a: U([0, 0, 12.5]), b: [hem * 0.7, 0.3 + lean * 0.3 + Math.abs(hem) * 0.5, (L.short ? 7.2 : 3.4) + P.bob * 0.5], r1: 3, r2: 4, ramp: L.dress, group: 1,
      tex: (p) => (L.apron && front(p, 0.45) && Math.abs(p.ex) < p.r * 0.45 && p.t < 0.85 ? L.apron[Math.min(3, p.shade + 1)] : p.shade) });
  }

  // bras (outil à deux mains : la main gauche suit le manche)
  const d = P.wd, dl = Math.hypot(...d), dir = d.map((v) => v / dl);
  const hR = U(P.hR);
  const hL = L.twoHand && !P.free && L.weapon ? add(hR, dir.map((v) => v * -2.2)) : U(P.hL);
  for (const side of [-1, 1]) {
    const h = side < 0 ? hL : hR, g = side < 0 ? 6 : 7;
    const sh = U([side * 3.5, 0, 17.2]);
    const el = ik(sh, h, 4.3, 4.3, [side * 0.5, -0.6, -0.4]);
    parts.push({ a: sh, b: el, r1: 1.35, r2: 1.2, ramp: L.top, group: g });
    parts.push({ a: el, b: h, r1: 1.2, r2: 1.05, ramp: L.top, group: g, tex: (p) => (p.t > 0.8 ? L.top[Math.max(0, p.shade - 1)] : p.shade) });
    parts.push({ a: h, r1: 1.25, ramp: L.skin, group: g });
  }
  weapon(parts, hR, dir, L.weapon);

  // tête, cheveux, chapeau
  const hr = L.head, head = U([0, 0.3, 17.6 + hr * 1.25]);
  const H = (v) => add(head, rotZ(v, P.twist));
  const hairR = L.scarf || L.hair;
  parts.push({
    a: head, r1: hr, ramp: L.skin, group: 4,
    tex: (p) => {
      const hs = heightOn(p);
      if (hs > (L.scarf ? 0.58 : 0.66) || !front(p, L.scarf ? 0.3 : 0.15)) return hairR[p.shade];
      if (L.headband && Math.abs(hs - 0.52) < 0.07) return C.CREAM[Math.max(1, p.shade)];
      return p.shade;
    },
  });
  for (const side of [-1, 1]) parts.push({ a: H([side * hr * 0.36, hr * 0.85, -0.1]), r1: 0.55, ramp: C.EYE, group: 5 });
  if (L.beard) parts.push({ a: H([0, hr * 0.6, -hr * 0.55]), r1: hr * 0.62, ramp: L.beard, group: 5, tex: (p) => (front(p, -0.1) ? p.shade : null) });
  if (L.bun) parts.push({ a: H([0, -hr * 0.5, hr * 0.85]), r1: hr * 0.45, ramp: L.hair, group: 10 });
  if (L.hat === 'straw') {
    const top = add(head, [0, 0, hr * 0.75]);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      if (i * i + j * j > 5) continue;
      parts.push({ a: add(top, rotZ([i * 1.45, j * 1.45, 0], P.twist)), r1: 1.25, ramp: C.STRAW, group: 10, tex: (p) => (p.ny < -0.2 ? 3 : 2) });
    }
    parts.push({ a: add(top, [0, 0, 1.2]), r1: 2.3, ramp: C.STRAW, group: 10, tex: (p) => (Math.abs(p.ny) < 0.18 ? C.RED[2] : p.shade) });
  } else if (L.hat === 'kasa') {
    parts.push({ a: add(head, [0, 0, hr * 0.55]), b: add(head, [0, 0, hr * 1.4]), r1: hr + 2.6, r2: 0.4, ramp: C.STRAW, group: 10,
      tex: (p) => (hash(p.x, p.y, 8) < 0.12 ? Math.max(0, p.shade - 1) : p.shade) });
  } else if (L.hat === 'turban') {
    parts.push({ a: add(head, [0, -0.1, hr * 0.45]), r1: hr * 0.98, ramp: C.CREAM, group: 10,
      tex: (p) => (front(p, -0.2) && heightOn(p) < 0.4 ? null : ((heightOn(p) * 3 + (p.ex / p.r) * 1.4 + 20) % 1 < 0.16 ? Math.max(0, p.shade - 1) : p.shade)) });
  } else if (L.hat === 'cap') {
    parts.push({ a: add(head, [0, -0.2, 0.6]), r1: hr + 0.25, ramp: C.LEATHER, group: 10, tex: (p) => (heightOn(p) < 0.4 ? null : p.shade) });
  }

  applyVariant(parts, P, L.hair);
  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall);
  liftAll(parts, P.lift);
  return parts;
}

export const villager = { anims: { ...HUMAN_ANIMS, ...WORK_ANIMS }, looks: [], civLook, slaveLook, headHeight: 30, pose, parts };
