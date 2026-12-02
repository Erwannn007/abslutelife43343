// Samouraï : armure lamellaire laquée, kabuto, hakama, katana à deux mains.
// Décliné en 5 niveaux d'équipement.
import { rotZ, add, ik, hash } from '../raster.js';
import { C, TAU, up1, front, heightOn, keyed, applyBlood, applyFall, cape, HUMAN_ANIMS, applyVariant } from './common.js';

// Apparence par niveau (1 → 5).
export const LOOKS = [
  { // 1 Ashigaru : fantassin, jingasa (chapeau conique), cuirasse noire simple
    scale: 0.96, armor: C.BLACK, lace: C.LEATHER, sode: 0, helm: 'jingasa', banner: false, hakama: C.LEATHER, blade: C.STEEL, blen: 10,
  },
  { // 2 Samouraï : laque rouge, kabuto sans cornes
    scale: 1, armor: C.LACQ, lace: C.GOLD, sode: 1, helm: 'plain', banner: false, hakama: C.INDIGO, blade: C.STEEL, blen: 10.5,
  },
  { // 3 Samouraï d'honneur : cornes dorées, sashimono
    scale: 1.05, armor: C.LACQ, lace: C.GOLD, sode: 1, helm: 'horns', banner: true, hakama: C.INDIGO, blade: C.STEEL, blen: 11,
  },
  { // 4 Hatamoto : laque noire lacée d'or, grandes cornes, horo (cape-ballon) rouge
    scale: 1.08, armor: C.BLACK, lace: C.GOLD, sode: 1.15, helm: 'horns', bigHorns: true, banner: true, horo: C.LACQ, hakama: C.INDIGO, blade: C.STEEL, blen: 11.5,
  },
  { // 5 Daimyo : laque pourpre lacée d'or, grandes cornes, horo pourpre
    scale: 1.12, armor: C.PURPLE, lace: C.GOLD, sode: 1.2, helm: 'horns', bigHorns: true, banner: true, horo: C.PURPLE, hakama: C.BLACK, blade: C.STEEL, blen: 12,
  },
  { // 6 Shogun : laque dorée lacée de rouge, grand cimier au soleil, lame légendaire
    scale: 1.16, armor: C.GOLDARM, lace: C.LACQ, sode: 1.25, helm: 'grand', bigHorns: true, banner: true, flag: C.GOLDARM, horo: C.ROYAL, hakama: C.BLACK, blade: C.GLOW, blen: 12.5,
  },
  { // 7 Kensei (saint du sabre) : laque blanche lacée de rouge, cornes d'argent, long manteau blanc
    scale: 1.19, armor: C.PEARL, lace: C.LACQ, sode: 1.2, helm: 'horns', bigHorns: true, hornRamp: C.SILVER, banner: true, flag: C.PEARL, cape: C.PEARL, hakama: C.INDIGO, blade: C.GLOW, blen: 13.5,
  },
  { // 8 Oni : armure noire lacée de sang, masque de démon rouge, cornes immenses, lame maudite
    scale: 1.24, armor: C.BLACK, lace: C.BLOODGLOW, sode: 1.35, helm: 'oni', bigHorns: true, hornK: 1.9, banner: true, flag: C.BLACK, emblem: C.BLOODGLOW,
    horo: C.BLACK, hakama: C.LACQ, blade: C.BLOODGLOW, blen: 14,
  },
];

function basePose() {
  return {
    fL: [-2.1, 0.8, 0], fR: [2.1, -0.6, 0], hR: [1.2, 4.6, 10.6],
    bob: 0, lean: 0.3, twist: 0.1, fall: 0, blood: 0, sword: [0.05, 0.72, 0.7], wave: 0,
  };
}

const STEP = { fL: [-2.1, 3.4, 0], fR: [2.1, -2.4, 0] };
const JODAN = { hR: [0.6, 1.2, 23], sword: [0, -0.45, 0.89], twist: -0.15, lean: -0.5, fR: [2.1, -1.4, 0], wave: 1 };
const CUT = { hR: [0.8, 7.2, 10], sword: [0.05, 0.9, -0.42], twist: 0.2, lean: 2, bob: -0.6, wave: -1, ...STEP };

function pose(anim, t) {
  const p = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  const g = basePose();
  p.wave = s;
  switch (anim) {
    case 'idle':
      p.bob = s * 0.25; p.hR[2] += s * 0.2;
      return p;
    case 'walk':
      p.fL = [-2.1, s * 3.2, Math.max(0, c) * 1.4];
      p.fR = [2.1, -s * 3.2, Math.max(0, -c) * 1.4];
      p.bob = (1 - Math.abs(s)) * 0.6 - 0.3;
      p.twist = 0.1 + s * 0.1; p.lean = 0.7;
      p.hR = [1.2, 4.8, 10.4 + Math.abs(s) * 0.4];
      p.wave = s * 1.5;
      return p;
    case 'attack':
      return keyed(basePose, [
        { t: 0, p: g }, { t: 0.35, p: JODAN }, { t: 0.55, p: CUT },
        { t: 0.75, p: { ...CUT, hR: [0.2, 6.8, 8.6], sword: [-0.15, 0.75, -0.64], twist: 0.25, lean: 1.8, wave: -0.5 } }, { t: 1, p: g },
      ], t);
    case 'attack2': // coupe horizontale
      return keyed(basePose, [
        { t: 0, p: g },
        { t: 0.35, p: { hR: [4.5, 0.5, 15], sword: [0.8, -0.5, 0.35], twist: -0.6, wave: 1 } },
        { t: 0.6, p: { hR: [-2, 6.5, 11.5], sword: [-0.9, 0.45, 0.05], twist: 0.65, lean: 1.6, wave: -1, ...STEP } },
        { t: 0.8, p: { hR: [-2.5, 5.5, 11], sword: [-0.95, 0.1, -0.15], twist: 0.7, lean: 1.4, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'combo':
      return keyed(basePose, [
        { t: 0, p: g }, { t: 0.2, p: JODAN }, { t: 0.43, p: CUT },
        { t: 0.57, p: { hR: [-1.5, 5, 14], sword: [-0.7, 0.3, 0.6], twist: 0.4, lean: 1, ...STEP } },
        { t: 0.71, p: { hR: [4.5, 6.5, 12], sword: [0.9, 0.4, 0.05], twist: -0.45, lean: 1.6, wave: 1, ...STEP } },
        { t: 1, p: g },
      ], t);
    case 'spin':
      Object.assign(p, { twist: t * TAU, hR: [4.8, 2, 12.5], sword: [0.95, 0.3, 0.05], bob: -0.8, lean: 0.6, fL: [-2.6, 0.5, 0], fR: [2.6, -0.5, 0], wave: s * 2 });
      return p;
    case 'special': { // Iaijutsu : ruée basse, puis dégainé-tranché fulgurant
      const low = { hR: [-2.6, 1.5, 10], sword: [-0.35, -0.85, 0.35], lean: 2.6, bob: -1.6, twist: -0.3, fL: [-2.3, 3, 0], fR: [2.3, -2.6, 0], wave: -1 };
      return keyed(basePose, [
        { t: 0, p: low }, { t: 0.43, p: { ...low, lean: 3.2 } },
        { t: 0.57, p: { hR: [4, 7, 12.5], sword: [0.85, 0.5, 0.15], twist: 0.7, lean: 2.6, bob: -1.2, fL: [-2.3, 3.5, 0], fR: [2.3, -3, 0], wave: 1.5 } },
        { t: 0.8, p: { hR: [5, 2, 14.5], sword: [0.6, -0.7, 0.4], twist: 0.9, lean: 1.8, wave: 1 } },
        { t: 1, p: g },
      ], t);
    }
    case 'cast': { // cri de guerre : lame levée, bras écartés
      const up = { hR: [3, 1, 24], sword: [0.25, -0.1, 0.96], lean: -1.2, bob: 0.5, twist: -0.2, fL: [-2.6, 0.5, 0], fR: [2.6, -0.5, 0], wave: 1.5 };
      return keyed(basePose, [{ t: 0, p: g }, { t: 0.4, p: up }, { t: 0.75, p: { ...up, wave: -1.5 } }, { t: 1, p: g }], t);
    }
    case 'charge':
      return pose('walk', t);
    case 'cheer':
      return pose('cast', t);
    case 'hurt':
      Object.assign(p, { lean: -1.6, bob: -0.4, hR: [2.5, 2, 13], sword: [0.4, 0.3, 0.86], fL: [-2.2, 1.5, 0], fR: [2.2, -1, 0] });
      return p;
    case 'die':
      Object.assign(p, { fall: t, blood: t > 0.5 ? 1 : 0, hR: [6.5, 0, 12], fL: [-2.6, 0, 0], fR: [2.4, 1, 0], sword: [0.9, 0.2, 0.3] });
      return p;
  }
  return p;
}

function parts(P, L) {
  const parts = [];
  const hipZ = 11 + P.bob, lean = P.lean;
  const U = (p) => { const r = rotZ(p, P.twist); return [r[0], r[1] + lean * Math.max(0, r[2] - 11) / 9, r[2] + P.bob]; };
  const A = L.armor;
  // plaques laquées : rangées alternées + laçage
  const lamellar = (rows, lacing = 4) => (p) => {
    const row = (p.t * rows) | 0;
    if (front(p, -0.2) && Math.abs(((p.ex / p.r) * lacing + 20) % 1 - 0.5) < 0.12 && row % 2 === 0) return up1(L.lace, p.shade);
    return row % 2 ? Math.max(0, p.shade - 1) : p.shade;
  };

  // hakama (pantalon large) + sandales
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 2, 0, hipZ];
    const ankle = [f[0], f[1], 1.2 + f[2]];
    const knee = ik(hj, ankle, 5.4, 5.2, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 2.2, r2: 2.1, ramp: L.hakama, group: g });
    parts.push({ a: knee, b: ankle, r1: 2.1, r2: 1.7, ramp: L.hakama, group: g, tex: (p) => (Math.abs(p.ex) < 0.35 ? Math.max(0, p.shade - 1) : p.shade) });
    parts.push({ a: ankle, b: add(ankle, [0, 2, -0.3]), r1: 1.05, r2: 0.95, ramp: C.STRAW, group: g });
  }
  parts.push({ a: [0, 0, hipZ], r1: 2.9, ramp: L.hakama, group: 1 });
  // kusazuri : jupe de plaques
  parts.push({ a: U([0, 0, 12.8]), b: [0, 0.3 + lean * 0.3, (L.sode ? 7.6 : 9) + P.bob], r1: 3.3, r2: L.sode ? 4.3 : 3.8, ramp: A, group: 1, tex: lamellar(3, 3) });
  // dô (cuirasse) + obi
  parts.push({
    a: U([0, 0, 11.5]), b: U([0, 0, 17.6]), r1: 3.1, r2: 3.6, ramp: A, group: 1,
    tex: (p) => (Math.abs(p.t - 0.04) < 0.07 ? C.CREAM[Math.max(1, p.shade)] : lamellar(5)(p)),
  });
  // sode : plaques d'épaules
  if (L.sode) {
    const k = L.sode;
    for (const side of [-1, 1]) {
      parts.push({ a: U([side * 3.7, -0.3, 18]), b: U([side * (4.5 + (k - 1) * 2), 0, 15.2 - (k - 1) * 3]), r1: 1.6 * k, r2: 1.85 * k, ramp: A, group: 2 + (side > 0 ? 1 : 0), tex: lamellar(4, 2) });
    }
  }
  if (L.cape) cape(parts, U, P, L.cape);
  // horo : cape-ballon gonflée dans le dos
  if (L.horo) {
    parts.push({ a: U([0, -4.6, 15.5]), r1: 4.3, ramp: L.horo, group: 16, tex: (p) => (Math.abs(p.ex) < p.r * 0.1 ? Math.max(0, p.shade - 1) : p.shade) });
  }

  // bras : les deux mains sur la poignée du katana
  const d = P.sword, dl = Math.hypot(...d), dir = d.map((v) => v / dl);
  const hR = U(P.hR), hL = add(hR, dir.map((v) => v * -2.2));
  for (const side of [-1, 1]) {
    const h = side < 0 ? hL : hR, g = side < 0 ? 6 : 7;
    const sh = U([side * 3.4, 0, 17]);
    const el = ik(sh, h, 4.4, 4.4, [side * 0.8, -0.4, -0.5]);
    parts.push({ a: sh, b: el, r1: 1.4, r2: 1.25, ramp: C.BLACK, group: g });
    parts.push({ a: el, b: h, r1: 1.25, r2: 1.05, ramp: C.BLACK, group: g, tex: (p) => (p.t > 0.75 ? up1(A, p.shade) : p.shade) });
    parts.push({ a: h, r1: 1.15, ramp: C.SKIN, group: g });
  }
  // katana
  {
    const at = (k) => add(hR, dir.map((v) => v * k));
    parts.push({ a: at(-3), b: at(0.6), r1: 0.55, ramp: C.BLACK, group: 12, tex: (p) => (hash(p.x, p.y, 3) < 0.35 ? C.CREAM[1] : p.shade) });
    parts.push({ a: at(1), r1: 1, ramp: C.GOLD, group: 12 });
    parts.push({ a: at(1.5), b: at(L.blen), r1: 0.5, r2: 0.3, ramp: L.blade, group: 12, tex: (p) => (Math.abs(p.ex) < 0.28 ? 3 : p.shade) });
  }

  // sashimono : hampe et étendard au-dessus du casque
  if (L.banner) {
    const base = U([0, -3.4, 14]), top = U([0, -3.7, 36]);
    parts.push({ a: base, b: top, r1: 0.45, ramp: C.WOOD, group: 14 });
    const rows = 5, flag = L.flag || C.CREAM, emb = L.emblem || C.RED;
    for (let i = 0; i < rows; i++) {
      const z = 35 - i * 1.05, wv = P.wave * 0.35 * (i / rows);
      const fy = i / (rows - 1);
      parts.push({
        a: U([0, -3.7, z]), b: U([-3.4, -3.7 - wv, z - 0.2]), r1: 0.62, ramp: flag, group: 15,
        tex: (p) => (Math.hypot(p.t - 0.55, (fy - 0.5) * 0.9) < 0.26 ? emb[Math.max(2, p.shade)] : p.shade),
      });
    }
  }

  // tête
  const hr = 3.1, head = U([0, 0.5, 18.2 + hr * 1.25]);
  const menpo = L.helm !== 'jingasa', oni = L.helm === 'oni';
  parts.push({
    a: head, r1: hr - 0.1, ramp: oni ? C.LACQ : C.SKIN, group: 4,
    tex: (p) => {
      if (oni) return Math.abs(heightOn(p) + 0.45) < 0.08 && front(p, 0.4) ? C.BONE[3] : p.shade; // masque de démon, crocs
      return menpo && heightOn(p) < -0.55 ? (L.helm === 'grand' ? C.GOLDARM : C.LACQ)[Math.min(2, p.shade)] : p.shade;
    },
  });
  for (const side of [-1, 1]) parts.push({ a: add(head, rotZ([side * hr * 0.36, hr * 0.85, 0.15], P.twist)), r1: oni ? 0.7 : 0.55, ramp: oni ? C.EMBER : C.EYE, group: 5 });

  if (L.helm === 'jingasa') {
    // chapeau conique laqué
    parts.push({ a: add(head, [0, 0, 2.3]), b: add(head, [0, 0, 4.4]), r1: hr + 1.7, r2: 0.4, ramp: C.BLACK, group: 10,
      tex: (p) => (hash(p.x, p.y, 8) < 0.1 ? Math.min(3, p.shade + 1) : p.shade) });
  } else {
    const helm = L.helm === 'grand' ? C.GOLDARM : L.helm === 'oni' ? C.BLACK : L.armor === C.PEARL ? C.PEARL : C.BLACK;
    const HR = L.hornRamp || C.GOLD;
    // shikoro : protège-nuque évasé, ouvert devant
    parts.push({
      a: add(head, [0, -0.3, 0.2]), b: add(head, rotZ([0, -1.4, -3], P.twist)), r1: hr + 0.1, r2: hr + 1.1, ramp: A, group: 10,
      tex: (p) => (front(p, -0.1) ? null : lamellar(4, 3)(p)),
    });
    // bol du casque
    parts.push({
      a: add(head, [0, -0.2, 0.8]), r1: hr + 0.2, ramp: helm, group: 10,
      tex: (p) => {
        const hs = heightOn(p);
        if (front(p, -0.05) && hs < 0.45) return null; // ouverture du visage
        if (hs > 0.2 && Math.abs(((p.ex / p.r) * 3 + 20) % 1 - 0.5) < 0.1) return Math.min(3, p.shade + 1); // côtes du bol
        return p.shade;
      },
    });
    for (const side of [-1, 1]) parts.push({ a: add(head, rotZ([side * (hr + 0.5), 0.8, 0.3], P.twist)), r1: 1, ramp: L.helm === 'grand' ? C.GOLD : A, group: 11 }); // fukigaeshi
    if (L.helm !== 'plain') {
      const k = L.hornK || (L.bigHorns ? 1.45 : 1);
      for (const side of [-1, 1]) {
        parts.push({ // kuwagata : cornes dorées
          a: add(head, rotZ([side * 0.7, hr * 0.85, hr * 0.6], P.twist)),
          b: add(head, rotZ([side * 2.6 * k, hr * 1.05, hr * (0.6 + 1.3 * k)], P.twist)), r1: 0.5 * Math.min(1.4, k), r2: 0.4, ramp: HR, group: 11,
        });
      }
      parts.push({ a: add(head, rotZ([0, hr * 0.95, hr * 0.5], P.twist)), r1: 0.75, ramp: HR, group: 11 }); // maedate
      if (L.helm === 'grand') {
        // grand cimier : soleil rouge cerclé d'or
        parts.push({ a: add(head, rotZ([0, hr * 0.9, hr * 1.25], P.twist)), r1: 1.5, ramp: C.GOLD, group: 11,
          tex: (p) => (Math.hypot(p.ex, p.ey) / p.r < 0.6 ? C.LACQ[Math.max(2, p.shade)] : p.shade) });
      }
    }
  }

  applyVariant(parts, P, C.BLACK);
  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall);
  return parts;
}

export const samurai = { anims: HUMAN_ANIMS, looks: LOOKS, pose, parts };
