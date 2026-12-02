// Samouraï : armure lamellaire laquée rouge lacée d'or, grandes sode aux épaules,
// kabuto noir à cornes dorées et protège-nuque évasé, menpo, hakama indigo,
// katana tenu à deux mains, sashimono (étendard) dans le dos.
import { rotZ, add, ik, hash } from '../raster.js';
import { C, TAU, up1, front, heightOn, keyed, applyBlood, applyFall, HUMAN_ANIMS } from './common.js';

function basePose() {
  return {
    fL: [-2.1, 0.8, 0], fR: [2.1, -0.6, 0], hR: [1.2, 4.6, 10.6],
    bob: 0, lean: 0.3, twist: 0.1, fall: 0, blood: 0, sword: [0.05, 0.72, 0.7], wave: 0,
  };
}

function pose(anim, t) {
  const p = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  p.wave = s;
  if (anim === 'idle') {
    p.bob = s * 0.25;
    p.hR[2] += s * 0.2;
  } else if (anim === 'walk') {
    p.fL = [-2.1, s * 3.2, Math.max(0, c) * 1.4];
    p.fR = [2.1, -s * 3.2, Math.max(0, -c) * 1.4];
    p.bob = (1 - Math.abs(s)) * 0.6 - 0.3;
    p.twist = 0.1 + s * 0.1;
    p.lean = 0.7;
    p.hR = [1.2, 4.8, 10.4 + Math.abs(s) * 0.4];
    p.wave = s * 1.5;
  } else if (anim === 'attack') {
    const g = basePose();
    return keyed(basePose, [
      { t: 0, p: g },
      // jodan : katana levé au-dessus de la tête, lame vers l'arrière
      { t: 0.35, p: { hR: [0.6, 1.2, 23], sword: [0, -0.45, 0.89], twist: -0.15, lean: -0.5, fR: [2.1, -1.4, 0], wave: 1 } },
      // coupe : grand pas en avant, la lame s'abat
      { t: 0.55, p: { hR: [0.8, 7.2, 10], sword: [0.05, 0.9, -0.42], twist: 0.2, lean: 2, bob: -0.6, fL: [-2.1, 3.4, 0], fR: [2.1, -2.4, 0], wave: -1 } },
      { t: 0.75, p: { hR: [0.2, 6.8, 8.6], sword: [-0.15, 0.75, -0.64], twist: 0.25, lean: 1.8, bob: -0.6, fL: [-2.1, 3.4, 0], fR: [2.1, -2.4, 0], wave: -0.5 } },
      { t: 1, p: g },
    ], t);
  } else if (anim === 'hurt') {
    p.lean = -1.6; p.bob = -0.4;
    p.hR = [2.5, 2, 13]; p.sword = [0.4, 0.3, 0.86];
    p.fL = [-2.2, 1.5, 0]; p.fR = [2.2, -1, 0];
  } else if (anim === 'die') {
    p.fall = t;
    p.blood = t > 0.5 ? 1 : 0;
    p.hR = [6.5, 0, 12];
    p.fL = [-2.6, 0, 0]; p.fR = [2.4, 1, 0];
    p.sword = [0.9, 0.2, 0.3];
  }
  return p;
}

// Plaques laquées : rangées alternées + laçage doré.
const lamellar = (rows, lacing = 4) => (p) => {
  const row = (p.t * rows) | 0;
  if (front(p, -0.2) && Math.abs(((p.ex / p.r) * lacing + 20) % 1 - 0.5) < 0.12 && row % 2 === 0) return up1(C.GOLD, p.shade);
  return row % 2 ? Math.max(0, p.shade - 1) : p.shade;
};

function parts(P) {
  const parts = [];
  const hipZ = 11 + P.bob, lean = P.lean;
  const U = (p) => { const r = rotZ(p, P.twist); return [r[0], r[1] + lean * Math.max(0, r[2] - 11) / 9, r[2] + P.bob]; };

  // hakama (pantalon large) + sandales
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 2, 0, hipZ];
    const ankle = [f[0], f[1], 1.2 + f[2]];
    const knee = ik(hj, ankle, 5.4, 5.2, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 2.2, r2: 2.1, ramp: C.INDIGO, group: g });
    parts.push({ a: knee, b: ankle, r1: 2.1, r2: 1.7, ramp: C.INDIGO, group: g, tex: (p) => (Math.abs(p.ex) < 0.35 ? Math.max(0, p.shade - 1) : p.shade) });
    parts.push({ a: ankle, b: add(ankle, [0, 2, -0.3]), r1: 1.05, r2: 0.95, ramp: C.STRAW, group: g });
  }
  parts.push({ a: [0, 0, hipZ], r1: 2.9, ramp: C.INDIGO, group: 1 });
  // kusazuri : jupe de plaques sur les hanches
  parts.push({ a: U([0, 0, 12.8]), b: [0, 0.3 + lean * 0.3, 7.6 + P.bob], r1: 3.3, r2: 4.3, ramp: C.LACQ, group: 1, tex: lamellar(3, 3) });
  // dô (cuirasse) + obi
  parts.push({
    a: U([0, 0, 11.5]), b: U([0, 0, 17.6]), r1: 3.1, r2: 3.6, ramp: C.LACQ, group: 1,
    tex: (p) => (Math.abs(p.t - 0.04) < 0.07 ? C.CREAM[Math.max(1, p.shade)] : lamellar(5)(p)),
  });
  // sode : grandes plaques d'épaules
  for (const side of [-1, 1]) {
    parts.push({ a: U([side * 3.8, -0.2, 18.4]), b: U([side * 4.9, 0.1, 14.6]), r1: 2.1, r2: 2.4, ramp: C.LACQ, group: 2 + (side > 0 ? 1 : 0), tex: lamellar(4, 2) });
  }

  // bras : les deux mains sur la poignée du katana
  const d = P.sword, dl = Math.hypot(...d), dir = d.map((v) => v / dl);
  const hR = U(P.hR), hL = add(hR, dir.map((v) => v * -2.2));
  for (const side of [-1, 1]) {
    const h = side < 0 ? hL : hR, g = side < 0 ? 6 : 7;
    const sh = U([side * 3.4, 0, 17]);
    const el = ik(sh, h, 4.4, 4.4, [side * 0.8, -0.4, -0.5]);
    parts.push({ a: sh, b: el, r1: 1.4, r2: 1.25, ramp: C.BLACK, group: g });
    parts.push({ a: el, b: h, r1: 1.25, r2: 1.05, ramp: C.BLACK, group: g, tex: (p) => (p.t > 0.75 ? up1(C.LACQ, p.shade) : p.shade) });
    parts.push({ a: h, r1: 1.15, ramp: C.SKIN, group: g });
  }
  // katana
  {
    const at = (k) => add(hR, dir.map((v) => v * k));
    parts.push({ a: at(-3), b: at(0.6), r1: 0.55, ramp: C.BLACK, group: 12, tex: (p) => (hash(p.x, p.y, 3) < 0.35 ? C.CREAM[1] : p.shade) });
    parts.push({ a: at(1), r1: 1, ramp: C.GOLD, group: 12 });
    parts.push({ a: at(1.5), b: at(12), r1: 0.5, r2: 0.3, ramp: C.STEEL, group: 12, tex: (p) => (Math.abs(p.ex) < 0.28 ? 3 : p.shade) });
  }

  // sashimono : hampe dans le dos et petit étendard blanc au disque rouge
  {
    // planté au-dessus du casque pour ne jamais cacher la tête
    const base = U([0, -3.4, 14]), top = U([0, -3.7, 36]);
    parts.push({ a: base, b: top, r1: 0.45, ramp: C.WOOD, group: 14 });
    const rows = 5;
    for (let i = 0; i < rows; i++) {
      const z = 35 - i * 1.05, wv = P.wave * 0.35 * (i / rows);
      const a = U([0, -3.7, z]), b = U([-3.4, -3.7 - wv, z - 0.2]);
      const fy = i / (rows - 1);
      parts.push({
        a, b, r1: 0.62, ramp: C.CREAM, group: 15,
        tex: (p) => (Math.hypot(p.t - 0.55, (fy - 0.5) * 0.9) < 0.26 ? C.RED[Math.max(2, p.shade)] : p.shade),
      });
    }
  }

  // tête : visage + menpo, kabuto, shikoro, fukigaeshi, kuwagata
  const hr = 3.1, head = U([0, 0.3, 17.6 + hr * 1.25]);
  parts.push({
    a: head, r1: hr - 0.1, ramp: C.SKIN, group: 4,
    tex: (p) => (heightOn(p) < -0.25 ? C.LACQ[Math.min(2, p.shade)] : p.shade), // menpo (masque)
  });
  for (const side of [-1, 1]) parts.push({ a: add(head, rotZ([side * hr * 0.36, hr * 0.85, 0.15], P.twist)), r1: 0.55, ramp: C.EYE, group: 5 });
  // shikoro : protège-nuque évasé, ouvert devant
  parts.push({
    a: add(head, [0, -0.3, 0.2]), b: add(head, rotZ([0, -1.4, -3], P.twist)), r1: hr + 0.2, r2: hr + 1.6, ramp: C.LACQ, group: 10,
    tex: (p) => (front(p, 0.15) ? null : lamellar(4, 3)(p)),
  });
  // bol du casque
  parts.push({
    a: add(head, [0, -0.1, 0.7]), r1: hr + 0.35, ramp: C.BLACK, group: 10,
    tex: (p) => {
      const hs = heightOn(p);
      if (front(p, 0.25) && hs < 0.28) return null; // ouverture du visage
      if (hs > 0.2 && Math.abs(((p.ex / p.r) * 3 + 20) % 1 - 0.5) < 0.1) return Math.min(3, p.shade + 1); // côtes du bol
      return p.shade;
    },
  });
  for (const side of [-1, 1]) {
    parts.push({ a: add(head, rotZ([side * (hr + 0.5), 0.8, 0.3], P.twist)), r1: 1, ramp: C.LACQ, group: 11 }); // fukigaeshi
    parts.push({ // kuwagata : cornes dorées
      a: add(head, rotZ([side * 0.7, hr * 0.85, hr * 0.6], P.twist)),
      b: add(head, rotZ([side * 2.6, hr * 1.05, hr * 1.9], P.twist)), r1: 0.5, r2: 0.4, ramp: C.GOLD, group: 11,
    });
  }
  parts.push({ a: add(head, rotZ([0, hr * 0.95, hr * 0.5], P.twist)), r1: 0.75, ramp: C.GOLD, group: 11 }); // maedate

  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall);
  return parts;
}

export const samurai = { scale: 1.05, anims: HUMAN_ANIMS, pose, parts };
