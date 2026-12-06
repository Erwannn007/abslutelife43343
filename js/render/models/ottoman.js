// Janissaire ottoman : dolama (long manteau ouvert) sur le chalvar bouffant, bottes jaunes,
// ceinture de tissu, grande moustache, börk de feutre blanc qui retombe dans le dos, kilij
// (sabre courbe) ; il épaule son tüfek (mousquet) pour tirer. Les sipahis portent la maille
// et le casque à turban, les pachas le grand turban à aigrette, le sultan le turban royal
// à trois plumes et le caftan d'or.
import { rotZ, add, ik, ramp, hash } from '../raster.js';
import { C, TAU, up1, front, heightOn, keyed, applyBlood, applyFall, cape, weapon, HUMAN_ANIMS, applyVariant } from './common.js';

const EMERALD = ramp('#0a2a18', '#145a32', '#1e8a4a', '#46b46a');
const NAVY = ramp('#0e1430', '#1c2858', '#2c3e80', '#4a62a8');
const OCHRE = ramp('#4a3010', '#7a5420', '#a87a34', '#d0a050');
const BOOT = ramp('#5a3a08', '#94681a', '#c89a2c', '#ecc860');
const FELT = ramp('#8a8478', '#c0b8a8', '#e4ddd0', '#fbf8f0');
const BROCADE = ramp('#5a3a0a', '#9c7218', '#d8ac34', '#fff0a0');

export const LOOKS = [
  { // 1 Azap : caftan court de laine, petit turban, sabre simple
    scale: 0.96, coat: OCHRE, legs: C.RED, boot: C.LEATHER, sash: C.RED, hat: 'sarik', top: C.RED, blade: C.STEEL, blen: 6.5,
  },
  { // 2 Janissaire : dolama bleue à brandebourgs, börk blanc à cuiller d'or, bottes jaunes
    scale: 1, coat: NAVY, legs: C.CREAM, boot: BOOT, sash: C.RED, frogs: C.GOLD, hat: 'bork', blade: C.STEEL, blen: 7,
  },
  { // 3 Sipahi : cotte de mailles, casque à turban et nasal, bouclier rond (kalkan)
    scale: 1.04, coat: C.RED, mail: true, legs: NAVY, boot: C.RED, sash: EMERALD, hat: 'cicak', kalkan: { ramp: C.RED, rim: C.GOLD }, blade: C.STEEL, blen: 7.5,
  },
  { // 4 Ağa des janissaires : dolama verte brodée d'or, börk à grand plumet, cape rouge
    scale: 1.08, coat: EMERALD, legs: C.RED, boot: BOOT, sash: C.RED, frogs: C.GOLD, trim: C.GOLD, hat: 'bork', plume: FELT, cape: C.RED, blade: C.STEEL, blen: 8,
  },
  { // 5 Bey : grand turban à calotte rouge, caftan rouge liseré d'or, revers de fourrure, kalkan d'or
    scale: 1.11, coat: C.RED, legs: NAVY, boot: BOOT, sash: C.GOLD, trim: C.GOLD, fur: C.FUR, hat: 'turban', top: C.RED, kalkan: { ramp: C.GOLD, rim: C.RED }, blade: C.STEEL, blen: 8.5,
  },
  { // 6 Pacha : turban à aigrette, caftan vert, kapaniça rouge fourrée
    scale: 1.15, coat: EMERALD, legs: C.RED, boot: BOOT, sash: C.GOLD, trim: C.GOLD, frogs: C.GOLD, fur: C.FUR, hat: 'turban', top: EMERALD, aigrette: 1, cape: C.RED, blade: C.STEEL, blen: 9,
  },
  { // 7 Grand Vizir : haut kavuk blanc à bande d'or, caftan blanc, manteau vert, lame bénie
    scale: 1.18, coat: FELT, legs: EMERALD, boot: BOOT, sash: EMERALD, trim: C.GOLD, fur: C.FUR, hat: 'kavuk', cape: EMERALD, blade: C.GLOW, blen: 9.5,
  },
  { // 8 Sultan : turban royal à trois plumes et rubis, caftan d'or, manteau pourpre fourré, kilij légendaire
    scale: 1.23, coat: BROCADE, brocade: true, legs: C.ROYAL, boot: C.RED, sash: C.ROYAL, trim: C.GOLD, fur: C.FUR_WHITE, hat: 'turban', big: true, top: C.ROYAL, aigrette: 3, cape: C.ROYAL, blade: C.GLOW, blen: 10.5,
  },
];

function basePose() {
  return {
    fL: [-2, 0.6, 0], fR: [2, -0.4, 0], hL: [-3.9, 0.8, 9.6], hR: [3.9, 2.4, 10],
    bob: 0, lean: 0.2, twist: 0, fall: 0, blood: 0, hem: 0, sword: [0.2, 0.45, 0.87], gun: 0,
  };
}

const STEP = { fL: [-2, 2.8, 0], fR: [2, -2.2, 0] };
const RAISE = { hR: [3, -0.5, 22], sword: [0.25, -0.5, 0.83], twist: -0.4, lean: -0.4, fR: [2, -1.4, 0] };
const CUT = { hR: [-0.5, 6.8, 10], sword: [-0.45, 0.8, -0.4], twist: 0.45, lean: 1.6, bob: -0.4, ...STEP };
const AIM = { gun: 1, hR: [2.2, 3.2, 15.6], sword: [0, 1, 0.06], twist: -0.15, lean: 0.4, fL: [-2, 2, 0], fR: [2, -1.6, 0] };

function pose(anim, t) {
  const p = basePose(), g = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  switch (anim) {
    case 'idle':
      p.bob = s * 0.25; p.hR[2] += s * 0.25; p.hL[2] += s * 0.2;
      return p;
    case 'walk':
      Object.assign(p, {
        fL: [-2, s * 3.1, Math.max(0, c) * 1.3], fR: [2, -s * 3.1, Math.max(0, -c) * 1.3],
        hL: [-4, -s * 2.2, 9.8], hR: [3.9, 2.4 + s * 1.2, 10.4], bob: (1 - Math.abs(s)) * 0.6 - 0.3, twist: s * 0.1, lean: 0.5, hem: s,
      });
      return p;
    case 'attack': // taille de haut en bas
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.35, p: RAISE }, { t: 0.55, p: CUT }, { t: 0.75, p: { ...CUT, hR: [-1, 6, 9], sword: [-0.55, 0.7, -0.45] } }, { t: 1, p: g }], t);
    case 'attack2': // revers horizontal
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { hR: [5, 0, 15], sword: [0.85, -0.45, 0.3], twist: -0.55 } },
        { t: 0.6, p: { hR: [-1.5, 6.5, 12], sword: [-0.85, 0.5, 0.1], twist: 0.6, lean: 1.4, ...STEP } },
        { t: 0.8, p: { hR: [-2.5, 5.5, 11], sword: [-0.9, 0.2, -0.1], twist: 0.65, lean: 1.2, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'combo': // taille, puis remontée
      return keyed(basePose, [
        { t: 0, p: g }, { t: 0.2, p: RAISE }, { t: 0.43, p: CUT },
        { t: 0.71, p: { hR: [4.5, 5.5, 17], sword: [0.6, 0.4, 0.7], twist: -0.45, lean: 1, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'spin':
      Object.assign(p, { twist: t * TAU, hR: [5.2, 1.5, 12.5], hL: [-4.5, 1, 12], sword: [0.95, 0.25, 0.08], bob: -0.8, lean: 0.6, fL: [-2.6, 0.5, 0], fR: [2.6, -0.5, 0], hem: s });
      return p;
    case 'special': { // Fetih : ruée basse puis taille montante
      const low = { hR: [4.5, -1, 9], sword: [0.6, -0.6, -0.2], lean: 2.6, bob: -1.4, twist: -0.4, fL: [-2.3, 3, 0], fR: [2.3, -2.6, 0] };
      return keyed(basePose, [
        { t: 0, p: low }, { t: 0.43, p: { ...low, lean: 3 } },
        { t: 0.57, p: { hR: [-1, 7, 15], sword: [-0.6, 0.55, 0.6], twist: 0.7, lean: 2, bob: -0.8, fL: [-2.3, 3.5, 0], fR: [2.3, -3, 0] } },
        { t: 0.8, p: { hR: [-2, 4, 18], sword: [-0.5, 0.1, 0.86], twist: 0.8, lean: 1.2 } },
        { t: 1, p: g },
      ], t);
    }
    case 'charge':
      Object.assign(p, {
        lean: 2.6, bob: -0.4, twist: -0.15, hR: [3.6, 3.5, 17], sword: [0.25, 0.6, 0.75], hL: [-4.4, -1.5, 11],
        fL: [-2, s * 4.2, Math.max(0, c) * 2.2], fR: [2, -s * 4.2, Math.max(0, -c) * 2.2], hem: s * 1.5,
      });
      return p;
    case 'cast': // mehter : sabre et poing levés, on chante la marche
    case 'cheer': {
      const up = { hR: [2.5, 1.5, 25], sword: [0.1, 0.1, 0.99], hL: [-3.2, 1.5, 22], bob: 0.5, lean: -0.8 };
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.4, p: up }, { t: 0.75, p: { ...up, hL: [-3.6, 2, 20] } }, { t: 1, p: g }], t);
    }
    case 'throw': // tüfek : on épaule, on vise, le coup part (recul)
      return keyed(basePose, [
        { t: 0, p: { ...AIM, hR: [3.4, 1.5, 12], sword: [0.1, 0.9, 0.4] } },
        { t: 0.35, p: AIM },
        { t: 0.5, p: AIM },
        { t: 0.62, p: { ...AIM, hR: [2.2, 2, 16.6], sword: [0, 0.95, 0.3], lean: -0.6 } },
        { t: 1, p: { ...AIM, hR: [3.4, 1.5, 12], sword: [0.1, 0.9, 0.4] } },
      ], t);
    case 'hurt':
      Object.assign(p, { lean: -1.6, bob: -0.4, hR: [5, -0.5, 14], hL: [-4.6, 1, 13], sword: [0.6, 0, 0.8], fL: [-2.2, 1.5, 0], fR: [2.2, -1, 0] });
      return p;
    case 'die':
      Object.assign(p, { fall: t, blood: t > 0.5 ? 1 : 0, hL: [-6.5, 1.5, 11], hR: [6.5, 0, 12], fL: [-2.6, 0, 0], fR: [2.4, 1, 0], sword: [0.9, 0.2, 0.3] });
      return p;
  }
  return p;
}

// turban : bandes de tissu enroulées en biais
const wrap = (p) => ((heightOn(p) * 3.2 + (p.ex / p.r) * 1.4 + 20) % 1 < 0.16 ? Math.max(0, p.shade - 1) : p.shade);

function parts(P, L) {
  const parts = [];
  const hipZ = 11 + P.bob, lean = P.lean;
  const U = (p) => { const r = rotZ(p, P.twist); return [r[0], r[1] + lean * Math.max(0, r[2] - 11) / 9, r[2] + P.bob]; };
  const TR = L.trim;
  const pattern = (p) => (L.brocade && hash(p.x >> 1, p.y >> 1, 21) < 0.22 ? Math.max(0, p.shade - 1) : p.shade); // brocart

  // chalvar bouffant rentré dans les bottes
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 2, 0, hipZ], ankle = [f[0], f[1], 1.2 + f[2]];
    const knee = ik(hj, ankle, 5.4, 5.2, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 2.1, r2: 2, ramp: L.legs, group: g });
    parts.push({ a: knee, b: ankle, r1: 1.9, r2: 1.3, ramp: L.legs, group: g, tex: (p) => (p.t > 0.42 ? L.boot[p.shade] : p.shade) });
    parts.push({ a: ankle, b: add(ankle, [0, 2.2, -0.2]), r1: 1.15, r2: 0.9, ramp: L.boot, group: g });
  }
  if (L.cape) cape(parts, U, P, L.cape);
  // dolama : long manteau ouvert devant sur le chalvar
  parts.push({ a: [0, 0, hipZ], r1: 2.8, ramp: L.coat, group: 1 });
  const hem = P.hem || 0;
  parts.push({
    a: U([0, 0, 12.4]), b: [hem * 0.7, 0.4 + lean * 0.3 + Math.abs(hem) * 0.5, 4.6 + P.bob * 0.5], r1: 3.1, r2: 4, ramp: L.coat, group: 1,
    tex: (p) => {
      if (front(p, 0.75) && Math.abs(p.ex) < p.r * 0.09) return L.legs[p.shade];                          // ouverture
      if (TR && (front(p, 0.55) && Math.abs(Math.abs(p.ex) - p.r * 0.15) < p.r * 0.06 || p.t > 0.93)) return up1(TR, p.shade); // liseré
      return pattern(p);
    },
  });
  // buste : manteau à brandebourgs, ou cotte de mailles ; ceinture de tissu
  parts.push({
    a: U([0, 0, 11.4]), b: U([0, 0, 17.6]), r1: 3, r2: 3.45, ramp: L.mail ? C.IRON : L.coat, group: 1,
    tex: (p) => {
      if (p.t > 0.05 && p.t < 0.22) return L.sash[(p.t * 14 | 0) % 2 ? p.shade : Math.max(0, p.shade - 1)];
      if (L.mail) return hash(p.x, p.y, 31) < 0.35 ? Math.max(0, p.shade - 1) : hash(p.x, p.y, 32) < 0.15 ? up1(C.IRON, p.shade) : p.shade;
      if (L.frogs && front(p, 0.45) && Math.abs(p.ex) < p.r * 0.4 && p.t > 0.3 && ((p.t * 7) % 1) < 0.22) return up1(L.frogs, p.shade);
      if (TR && front(p, 0.7) && Math.abs(p.ex) < p.r * 0.07) return up1(TR, p.shade);
      return pattern(p);
    },
  });
  // revers de fourrure
  if (L.fur) for (const side of [-1, 1]) parts.push({ a: U([side * 2.4, 0.6, 18.4]), b: U([side * 1.3, 2.7, 13.6]), r1: 1.15, r2: 0.8, ramp: L.fur, group: 2,
    tex: (p) => (hash(p.x, p.y, 7) < 0.25 ? Math.max(0, p.shade - 1) : p.shade) });

  // bras (le tüfek se tient à deux mains)
  const d = P.sword, dl = Math.hypot(...d), dir = d.map((v) => v / dl);
  const hR = U(P.hR), hL = P.gun ? add(hR, dir.map((v) => v * 4.2)) : U(P.hL);
  for (const side of [-1, 1]) {
    const h = side < 0 ? hL : hR, g = side < 0 ? 6 : 7;
    const sh = U([side * 3.5, 0, 17.2]);
    const el = ik(sh, h, 4.3, 4.3, [side * 0.5, -0.6, -0.4]);
    parts.push({ a: sh, b: el, r1: 1.45, r2: 1.3, ramp: L.mail ? C.IRON : L.coat, group: g });
    parts.push({ a: el, b: h, r1: 1.3, r2: 1.1, ramp: L.coat, group: g, tex: (p) => (TR && p.t > 0.8 ? up1(TR, p.shade) : pattern(p)) });
    parts.push({ a: h, r1: 1.2, ramp: C.SKIN, group: g });
  }
  if (P.gun > 0.5) {
    // tüfek : crosse de bois, long canon d'acier, garnitures de laiton
    const at = (k) => add(hR, dir.map((v) => v * k));
    parts.push({ a: at(-2.6), b: at(5), r1: 0.75, r2: 0.55, ramp: C.WOOD, group: 12 });
    parts.push({ a: at(2), b: at(11), r1: 0.42, ramp: C.STEEL, group: 12 });
    parts.push({ a: at(5), r1: 0.6, ramp: C.GOLD, group: 12 });
  } else {
    weapon(parts, hR, dir, { kind: 'scimitar', len: L.blen, blade: L.blade });
    parts.push({ a: add(hR, dir.map((v) => v * 0.9)), r1: 0.75, ramp: C.GOLD, group: 12 }); // garde
  }
  // kalkan : bouclier rond en osier tressé, cercles d'or
  if (L.kalkan && !P.gun) {
    const K = L.kalkan, c0 = add(hL, [-1.2, 0.9, 0.4]);
    parts.push({ a: c0, b: add(c0, [-0.4, 0.2, 0]), r1: 2.7, ramp: K.ramp, group: 13,
      tex: (p) => {
        const r = Math.hypot(p.ex, p.ey) / p.r;
        if (r > 0.8 || Math.abs(r - 0.5) < 0.06) return K.rim[Math.min(3, p.shade + 1)];
        if (r < 0.18) return C.GOLD[3];
        return ((Math.atan2(p.ey, p.ex) * 4 + r * 9) % 1 + 1) % 1 < 0.3 ? Math.max(0, p.shade - 1) : p.shade; // tressage en spirale
      } });
  }

  // tête : moustache, coiffe
  const hr = 3.1, head = U([0, 0.3, 17.6 + hr * 1.25]);
  const H = (v) => add(head, rotZ(v, P.twist));
  parts.push({ a: head, r1: hr, ramp: C.SKIN, group: 4 });
  for (const side of [-1, 1]) {
    parts.push({ a: H([side * hr * 0.36, hr * 0.85, 0]), r1: 0.55, ramp: C.EYE, group: 5 });
    parts.push({ a: H([side * 0.3, hr * 0.97, -0.95]), b: H([side * 1.9, hr * 0.78, -1.5]), r1: 0.55, r2: 0.3, ramp: C.HAIR, group: 5 }); // moustache
  }
  const W = L.big ? 1.5 : 1;
  switch (L.hat) {
    case 'sarik': // petit turban et sa calotte
      parts.push({ a: H([0, -0.1, 1.2]), r1: hr + 0.3, ramp: FELT, group: 10, tex: (p) => (front(p, -0.1) && heightOn(p) < 0.3 ? null : wrap(p)) });
      parts.push({ a: H([0, -0.1, hr * 0.75 + 0.8]), r1: 1.6, ramp: L.top, group: 11 });
      break;
    case 'bork': { // börk : haut bonnet de feutre qui retombe dans le dos, cuiller d'or devant
      parts.push({ a: H([0, -0.2, 1.4]), r1: hr + 0.2, ramp: FELT, group: 10, tex: (p) => (front(p, -0.2) && heightOn(p) < 0.5 ? null : p.shade) });
      parts.push({ a: H([0, -0.3, hr * 0.7]), b: H([0, -1.3, hr + 4.6]), r1: 2.5, r2: 2, ramp: FELT, group: 10 });
      parts.push({ a: H([0, -1.6, hr + 4.6]), b: H([0, -4.3, -1.4]), r1: 1.7, r2: 1.35, ramp: FELT, group: 14,
        tex: (p) => (Math.abs(p.ex) < 0.25 ? Math.max(0, p.shade - 1) : p.shade) });
      parts.push({ a: H([0, hr * 0.92, 1.4]), b: H([0, hr * 0.95, 3.8]), r1: 0.6, r2: 0.4, ramp: C.GOLD, group: 11 });
      if (L.plume) for (const s of [-1, 0, 1]) parts.push({ a: H([s * 0.3, hr * 0.85, 3.4]), b: H([s * 1.4, 1.6, hr + 8.5 - Math.abs(s)]), r1: 0.55, r2: 0.25, ramp: L.plume, group: 11 });
      break;
    }
    case 'cicak': { // casque à pointe, turban enroulé à la base, nasal, camail
      parts.push({ a: H([0, -0.1, 1.1]), r1: hr + 0.2, ramp: C.STEEL, group: 10, tex: (p) => (front(p, -0.1) && heightOn(p) < 0.42 ? null : p.shade) });
      parts.push({ a: H([0, -0.1, hr * 0.9]), b: H([0, -0.1, hr + 3.4]), r1: 1.6, r2: 0.25, ramp: C.STEEL, group: 11 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        parts.push({ a: H([Math.cos(a) * (hr + 0.3), Math.sin(a) * (hr + 0.3), 1.3]), r1: 0.95, ramp: FELT, group: 11 });
      }
      parts.push({ a: H([0, hr + 0.25, 1.4]), b: H([0, hr + 0.15, -0.9]), r1: 0.32, ramp: C.STEEL, group: 11 });
      parts.push({ a: H([0, -1.6, -0.6]), b: H([0, -2.4, -2.8]), r1: 2.4, r2: 2.2, ramp: C.IRON, group: 10, tex: (p) => (hash(p.x, p.y, 31) < 0.35 ? Math.max(0, p.shade - 1) : p.shade) });
      break;
    }
    case 'kavuk': { // haut turban cylindrique, bande d'or en biais
      parts.push({ a: H([0, -0.3, 1.5]), b: H([0, -0.5, hr + 5]), r1: 3.4, r2: 3.1, ramp: FELT, group: 10,
        tex: (p) => {
          if (front(p, -0.1) && p.t < 0.1) return null;
          return Math.abs(((p.t * 1.6 - (p.ex / p.r) * 0.35) + 20) % 1 - 0.5) < 0.07 ? up1(C.GOLD, p.shade) : p.shade;
        } });
      parts.push({ a: H([0, -0.2, 1.2]), r1: hr + 0.2, ramp: FELT, group: 10, tex: (p) => (front(p, -0.1) && heightOn(p) < 0.35 ? null : wrap(p)) });
      break;
    }
    case 'turban': { // grand turban rond, calotte de couleur, aigrette
      const cz = 2.9 + (L.big ? 0.6 : 0);
      parts.push({ a: H([0, -0.2, cz]), r1: hr + W, ramp: FELT, group: 10,
        tex: (p) => { const hs = heightOn(p); if (front(p, -0.2) && hs < 0.05) return null; if (hs < -0.45) return null; return wrap(p); } });
      parts.push({ a: H([0, -0.2, cz + hr + W - 1.2]), r1: 1.7 + (L.big ? 0.4 : 0), ramp: L.top, group: 11 });
      if (L.aigrette) {
        const j = H([0, hr + W - 0.6, cz + 1.6]);
        parts.push({ a: j, r1: 0.9, ramp: C.GOLD, group: 11 });
        parts.push({ a: add(j, rotZ([0, 0.5, 0.1], P.twist)), r1: 0.5, ramp: C.LACQ, group: 11 }); // rubis
        for (let i = 0; i < L.aigrette; i++) {
          const s = L.aigrette === 1 ? 0 : i - 1;
          parts.push({ a: add(j, [0, 0, 0.6]), b: add(j, rotZ([s * 1.6, -1.6 - Math.abs(s), 6.5 - Math.abs(s) * 1.2], P.twist)), r1: 0.6, r2: 0.25, ramp: L.big ? FELT : C.PLUME, group: 11 });
        }
        if (L.big) for (const s of [-1, 1]) parts.push({ a: H([s * 1.2, hr + W - 1, cz]), r1: 0.6, ramp: C.LACQ, group: 11 }); // pierreries
      }
      break;
    }
  }

  applyVariant(parts, P, C.HAIR);
  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall);
  return parts;
}

export const ottoman = { anims: { ...HUMAN_ANIMS, throw: { frames: 6, fps: 10, once: true } }, looks: LOOKS, pose, parts };
