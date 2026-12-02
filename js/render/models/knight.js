// Chevalier : le modèle de BRAINLESS (people.js), armure d'acier, tabard bleu à croix
// dorée, heaume à fente, plumet rouge, épée et bouclier.
import { rotZ, add, ik } from '../raster.js';
import { C, TAU, up1, front, heightOn, keyed, applyBlood, applyFall, HUMAN_ANIMS } from './common.js';

function basePose() {
  return {
    fL: [-1.9, 0, 0], fR: [1.9, 0, 0], hL: [-3.4, 3.4, 11], hR: [3.8, 3, 9.5],
    bob: 0, lean: 0, twist: 0, fall: 0, blood: 0, sword: [0.15, 0.55, 0.82],
  };
}

function pose(anim, t) {
  const p = basePose();
  const ph = t * TAU, s = Math.sin(ph), c = Math.cos(ph);
  if (anim === 'idle') {
    p.bob = s * 0.25;
    p.hR[2] += s * 0.25;
    p.hL[2] += s * 0.25;
  } else if (anim === 'walk') {
    p.fL = [-1.9, s * 3, Math.max(0, c) * 1.3];
    p.fR = [1.9, -s * 3, Math.max(0, -c) * 1.3];
    p.bob = (1 - Math.abs(s)) * 0.6 - 0.3;
    p.twist = s * 0.12;
    p.lean = 0.4;
    p.hR[2] += s * 0.4;
    p.sword = [0.2, 0.75, 0.62];
  } else if (anim === 'attack') {
    const g = basePose();
    return keyed(basePose, [
      { t: 0, p: g },
      { t: 0.35, p: { hR: [2.5, -1, 21.5], hL: [-3.6, 2.6, 12], sword: [0, -0.55, 0.84], twist: -0.3, lean: -0.4, fR: [1.9, -1.5, 0] } },
      { t: 0.55, p: { hR: [1.5, 6.5, 11], hL: [-4, 1.5, 10], sword: [0, 0.85, -0.5], twist: 0.35, lean: 1.6, fL: [-1.9, 2.5, 0], fR: [1.9, -2, 0] } },
      { t: 0.75, p: { hR: [2, 6, 10], hL: [-4, 1.5, 10], sword: [0.2, 0.8, -0.55], twist: 0.3, lean: 1.4, fL: [-1.9, 2.5, 0], fR: [1.9, -2, 0] } },
      { t: 1, p: g },
    ], t);
  } else if (anim === 'hurt') {
    p.lean = -1.6; p.bob = -0.4;
    p.hR = [5, -0.5, 14]; p.hL = [-4.6, 1, 13];
    p.sword = [0.6, 0, 0.8];
    p.fL = [-2.2, 1.5, 0]; p.fR = [2.2, -1, 0];
  } else if (anim === 'die') {
    p.fall = t;
    p.blood = t > 0.5 ? 1 : 0;
    p.hL = [-6.5, 1.5, 11]; p.hR = [6.5, 0, 12];
    p.fL = [-2.6, 0, 0]; p.fR = [2.4, 1, 0];
    p.sword = [0.9, 0.2, 0.3];
  }
  return p;
}

function parts(P) {
  const parts = [];
  const hipZ = 11 + P.bob, lean = P.lean;
  const U = (p) => { const r = rotZ(p, P.twist); return [r[0], r[1] + lean * Math.max(0, r[2] - 11) / 9, r[2] + P.bob]; };

  // jambes
  for (const side of [-1, 1]) {
    const f = side < 0 ? P.fL : P.fR, g = side < 0 ? 8 : 9;
    const hj = [side * 1.9, 0, hipZ];
    const ankle = [f[0], f[1], 1.2 + f[2]];
    const knee = ik(hj, ankle, 5.4, 5.2, [0, 1, 0.1]);
    parts.push({ a: hj, b: knee, r1: 1.75, r2: 1.5, ramp: C.STEEL, group: g });
    parts.push({ a: knee, b: ankle, r1: 1.45, r2: 1.25, ramp: C.STEEL, group: g, tex: (p) => (p.t < 0.15 ? up1([0, 1, 2, 3], p.shade) : p.shade) });
    parts.push({ a: ankle, b: add(ankle, [0, 2, -0.3]), r1: 1.15, r2: 1, ramp: C.STEEL, group: g });
  }
  // bassin + buste au tabard
  parts.push({ a: [0, 0, hipZ], r1: 2.7, ramp: C.BLUE, group: 1 });
  parts.push({
    a: U([0, 0, 11]), b: U([0, 0, 17.6]), r1: 3, r2: 3.5, ramp: C.BLUE, group: 1,
    tex: (p) => {
      if (front(p, 0.4) && (Math.abs(p.ex) < p.r * 0.2 || Math.abs(p.t - 0.55) < 0.1)) return up1(C.GOLD, p.shade);
      if (Math.abs(p.t - 0.05) < 0.08) return C.GOLD[Math.max(1, p.shade)];
      return p.shade;
    },
  });
  for (const side of [-1, 1]) parts.push({ a: U([side * 3.6, -0.2, 17.6]), r1: 2, ramp: C.STEEL, group: 2 + (side > 0 ? 1 : 0) });

  // bras
  const hands = {};
  for (const side of [-1, 1]) {
    const h = U(side < 0 ? P.hL : P.hR), g = side < 0 ? 6 : 7;
    const sh = U([side * 3.5, 0, 17.2]);
    const el = ik(sh, h, 4.3, 4.3, [side * 0.5, -0.6, -0.4]);
    parts.push({ a: sh, b: el, r1: 1.35, r2: 1.2, ramp: C.STEEL, group: g });
    parts.push({ a: el, b: h, r1: 1.2, r2: 1.05, ramp: C.STEEL, group: g });
    parts.push({ a: h, r1: 1.25, ramp: C.STEEL, group: g });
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
    parts.push({ a: at(1.8), b: at(10.5), r1: 0.62, r2: 0.35, ramp: C.STEEL, group: 12, tex: (p) => (Math.abs(p.ex) < 0.3 ? 3 : p.shade) });
  }
  // bouclier (bras gauche)
  {
    const sl = add(hands[-1], [-1.3, 0.9, 0]);
    parts.push({
      a: add(sl, [0, 0, 2.7]), b: add(sl, [0, 0.3, -2.4]), r1: 2.9, r2: 1.6, ramp: C.BLUE, group: 13,
      tex: (p) => {
        const d2 = Math.hypot(p.ex, p.ey) / p.r;
        if (d2 > 0.74) return C.GOLD[Math.min(3, p.shade)];
        if (d2 < 0.22 && front(p, 0.2)) return C.GOLD[3];
        return p.shade;
      },
    });
  }
  // heaume + plumet
  const hr = 3.1, head = U([0, 0.3, 17.6 + hr * 1.25]);
  parts.push({
    a: head, r1: hr + 0.3, ramp: C.STEEL, group: 4,
    tex: (p) => {
      const hs = heightOn(p);
      if (front(p, 0.3) && Math.abs(hs - 0.08) < 0.13) return [14, 12, 16]; // fente du heaume
      if (front(p, 0.5) && Math.abs(p.ex) < p.r * 0.12 && hs < 0.05) return Math.max(0, p.shade - 1);
      return p.shade;
    },
  });
  parts.push({ a: add(head, rotZ([0, -0.6, 3.2], P.twist)), b: add(head, rotZ([0, -3.8, 5.4], P.twist)), r1: 1.3, r2: 0.6, ramp: C.PLUME, group: 5 });

  if (P.blood) applyBlood(parts);
  applyFall(parts, P.fall);
  return parts;
}

export const knight = { scale: 1.05, anims: HUMAN_ANIMS, pose, parts };
