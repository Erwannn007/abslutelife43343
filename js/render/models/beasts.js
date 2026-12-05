// Animaux sauvages et domestiques (charte BRAINLESS) : un quadrupède paramétrique (corps,
// cou, tête, 4 pattes en cinématique inverse, queue) décliné en cerf, sanglier, loup / chien,
// mouton, vache et cheval, plus la poule (bipède). Mêmes animations pour tous, chacun à sa
// façon : idle walk run eat sleep attack hurt die (couché sur le flanc).
// Apparence : M.animalLook({ coat, young, male, tame }) ; M.looks = quelques exemples (planche).
import { rotZ, add, ik, hash, ramp } from '../raster.js';
import { C, TAU, front, heightOn, keyed } from './common.js';

export const ANIMAL_ANIMS = {
  idle: { frames: 4, fps: 3 },
  walk: { frames: 8, fps: 10 },
  run: { frames: 6, fps: 14 },
  eat: { frames: 4, fps: 3 },          // il broute, tête au sol
  sleep: { frames: 2, fps: 1 },        // couché, pattes repliées
  attack: { frames: 6, fps: 12, once: true }, // morsure, coup de boutoir, coup de corne, ruade
  hurt: { frames: 2, fps: 8, once: true },
  die: { frames: 6, fps: 9, once: true },     // il tombe sur le flanc
  ko: { frames: 6, fps: 6, once: true },      // mort de vieillesse (la même chute, sans le sang)
};

// ---- matières
const R = {
  DEER: ramp('#4a2614', '#7a4424', '#a5653a', '#c98a58'),
  DEER_RED: ramp('#4a1e10', '#7c3418', '#a8502a', '#cc7444'),
  BOAR: ramp('#1e1612', '#3a2a20', '#56402e', '#735842'),
  BOAR_RED: ramp('#2e1a10', '#52301c', '#74482a', '#946440'),
  SNOUT: ramp('#5a3a38', '#8a5a56', '#b48078', '#d8a49a'),
  WOLF: ramp('#33363c', '#585c64', '#80858e', '#aab0b8'),
  WOLF_BROWN: ramp('#3a2e24', '#5e4a38', '#857058', '#ab9678'),
  WOLF_BLACK: ramp('#121216', '#22232a', '#363842', '#50535e'),
  DOG_TAN: ramp('#4a2e14', '#7a4e24', '#a8743a', '#d09c5c'),
  DOG_BW: ramp('#16161c', '#2a2a34', '#40404e', '#5c5c6c'),
  CREAM: ramp('#8f8470', '#c2b8a0', '#e6dcc4', '#fbf4e2'),
  WOOL: ramp('#9a907c', '#c8bea6', '#e8e0cc', '#fffaee'),
  WOOL_DARK: ramp('#2e2822', '#4a4038', '#665a4e', '#857866'),
  FACE: ramp('#141214', '#262226', '#3a3438', '#544c50'),
  COW: ramp('#8a8478', '#bdb6a8', '#e2dccf', '#fbf7ee'),
  COW_BROWN: ramp('#3e2212', '#66381e', '#8e522e', '#b47244'),
  PATCH: ramp('#141214', '#241f20', '#38302e', '#4e4440'),
  PINK: ramp('#7a4448', '#b06a6c', '#d8908e', '#f2b8b0'),
  HORSE_BAY: ramp('#2e160c', '#552a14', '#7e4220', '#a65e32'),
  HORSE_CHESTNUT: ramp('#4a2010', '#7a3818', '#a85424', '#d0783a'),
  HORSE_BLACK: ramp('#0e0c10', '#1e1a20', '#302a32', '#4a424c'),
  HORSE_GREY: ramp('#5e6068', '#8e9098', '#b8bac2', '#e2e4ea'),
  HORSE_PALE: ramp('#7a6440', '#a88c5c', '#d0b47e', '#ecd6a4'),
  HOOF: ramp('#141010', '#2a2220', '#3e3430', '#5a4c44'),
  HORN: ramp('#5a4e3a', '#8e7e5e', '#c2b28c', '#ece0c0'),
  HEN: ramp('#5a3418', '#8a5428', '#b4763a', '#d89c58'),
  HEN_WHITE: ramp('#9a9a9a', '#c8c8c4', '#ecece6', '#ffffff'),
  HEN_BLACK: ramp('#101018', '#1e1e2a', '#30304a', '#4a4a6c'),
  COMB: ramp('#5a0a10', '#9a1420', '#d42232', '#ff5a5a'),
  BEAK: ramp('#7a5010', '#b8821e', '#e8b43a', '#ffe07a'),
  TAIL_GREEN: ramp('#0e2a1e', '#1a4a32', '#286e48', '#40a068'),
  COLLAR: ramp('#4a0c14', '#8a1626', '#c42838', '#ec5a5e'),
  SADDLE: ramp('#2e1c10', '#4e3220', '#6e4a2e', '#8e6440'),
  MOUTH: [[40, 10, 12], [40, 10, 12], [80, 20, 24], [120, 40, 40]],
};
const EYE = C.EYE, NOSE = C.BLACK;
const lerp = (a, b, u) => a + (b - a) * u;
const mix = (p, q, u) => p.map((v, i) => v + (q[i] - v) * u);
const grain = (k = 23) => (p) => (hash(p.x, p.y, k) < 0.16 ? Math.max(0, p.shade - 1) : hash(p.x, p.y, k + 1) > 0.94 ? Math.min(3, p.shade + 1) : p.shade);

// ---------------------------------------------------------------- poses communes
function basePose() {
  // pieds : décalages [avant, hauteur] de chaque patte (avG, avD, arG, arD)
  return { fl: [0, 0], fr: [0, 0], bl: [0, 0], br: [0, 0], bob: 0, pitch: 0, eat: 0, headUp: 0, jaw: 0, tail: 0, lie: 0, roll: 0, lunge: 0, blood: 0, kick: 0, turn: 0 };
}

// S = gabarit de l'espèce (amplitudes des pas, du galop)
function quadPose(S, anim, t) {
  const p = basePose(), ph = t * TAU, s = Math.sin(ph);
  const leg = (o, st, lf) => [Math.sin(ph + o) * st, Math.max(0, Math.cos(ph + o)) * lf];
  switch (anim) {
    case 'idle':
      p.bob = s * 0.25; p.tail = Math.sin(ph * 2) * 0.4; p.headUp = Math.max(0, Math.sin(ph)) * 0.15; p.turn = Math.sin(ph) * 0.12;
      return p;
    case 'walk': // pas diagonal : avG avec arD, avD avec arG
      Object.assign(p, { fl: leg(0, S.stride, S.lift), br: leg(0.2, S.stride, S.lift), fr: leg(Math.PI, S.stride, S.lift), bl: leg(Math.PI + 0.2, S.stride, S.lift) });
      p.bob = Math.abs(Math.cos(ph)) * 0.35 - 0.2; p.tail = s * 0.3; p.headUp = Math.cos(ph * 2) * 0.08;
      return p;
    case 'run': { // galop : l'arrière pousse, l'avant reçoit, le dos ondule
      const st = S.stride * 1.8, lf = S.lift * 1.8;
      Object.assign(p, { bl: leg(0, st, lf), br: leg(0.35, st, lf), fl: leg(Math.PI, st, lf), fr: leg(Math.PI + 0.35, st, lf) });
      p.bob = Math.sin(ph) * 0.9 + 0.4; p.pitch = Math.sin(ph + 0.6) * 0.1; p.tail = 0.6 + s * 0.3; p.headUp = -0.1 + Math.cos(ph) * 0.15;
      return p;
    }
    case 'eat':
      p.eat = 1; p.jaw = Math.max(0, s) * 0.6; p.tail = Math.sin(ph * 2) * 0.4; p.fl = [0.6, 0]; p.fr = [-0.3, 0];
      return p;
    case 'sleep':
      p.lie = 1; p.eat = 0.25; p.bob = s * 0.15; p.tail = -0.4;
      return p;
    case 'attack':
      return keyed(basePose, [
        { t: 0, p: {} },
        { t: 0.35, p: S.attack.wind },
        { t: 0.55, p: S.attack.hit },
        { t: 0.75, p: S.attack.hit },
        { t: 1, p: {} },
      ], t);
    case 'hurt':
      Object.assign(p, { lunge: -0.8, headUp: 0.6, jaw: 0.6, bob: -0.3, fl: [-0.6, 0.6], fr: [-0.4, 0] });
      return p;
    case 'die':
      Object.assign(p, { roll: Math.min(1, t * 1.3), blood: t > 0.4 ? 1 : 0, eat: 0.3 * t, jaw: 0.4, tail: -0.5,
        fl: [1.2 * t, 0], fr: [1.6 * t, 0], bl: [-1.2 * t, 0], br: [-1.6 * t, 0] });
      return p;
  }
  return p;
}

// Blessure : quelques taches de sang sur le corps et le cou seulement (pas un animal tout rouge).
function bleed(parts) {
  for (const part of parts) {
    if (part.group !== 1 && part.group !== 3) continue;
    const t0 = part.tex;
    part.tex = (p) => {
      const r = t0 ? t0(p) : p.shade;
      if (r === null) return null;
      return hash(p.x >> 1, p.y >> 1, 78) < 0.16 ? C.BLOOD[Math.min(3, Math.max(1, p.shade))] : r;
    };
  }
}

// Couché sur le flanc : rotation autour de l'axe avant-arrière, puis on le pose au sol.
function rollParts(parts, roll, rest) {
  if (!roll) return;
  const a = (roll * Math.PI) / 2, cs = Math.cos(a), sn = Math.sin(a);
  const tr = (v) => [v[0] * cs - v[2] * sn + rest * 0.5 * sn, v[1], v[0] * sn + v[2] * cs + rest * sn * 0.85];
  for (const q of parts) { q.a = tr(q.a); if (q.b) q.b = tr(q.b); }
}

// ---------------------------------------------------------------- quadrupède générique
// S = { L, hipZ, shZ, bodyR, chestR, w, legR, foot, neck:{ f, z, len, up, r1, r2 }, headR, head(parts, H, P, L, g) , tail(parts, root, P, L) }
function quad(S, P, L) {
  const parts = [];
  const k = (S.headK || 1) * (L.young ? 1.12 : 1); // les petits : tête un peu plus grosse
  const lie = P.lie, hipZ = lerp(S.hipZ, S.bodyR * 0.95, lie) + P.bob, shZ = lerp(S.shZ, S.chestR * 0.95, lie) + P.bob;
  const pc = Math.cos(P.pitch), ps = Math.sin(P.pitch), mid = (S.hipZ + S.shZ) / 2;
  // corps : tangage autour du milieu, élan vers l'avant (lunge)
  const B = (v) => { const f = v[1], z = v[2] - mid; return [v[0], f * pc + z * ps + P.lunge, -f * ps + z * pc + mid + (v[2] > 0 ? 0 : 0)]; };
  const hb = [0, -S.L / 2, hipZ], sb = [0, S.L / 2, shZ];
  const coat = L.coat, belly = L.belly || coat;
  const bodyTex = S.bodyTex ? S.bodyTex(L) : (p) => (L.belly && heightOn(p) < -0.45 ? up(belly, p.shade) : grain()(p));

  // pattes : racines sur le corps, pieds au sol (décalés par la pose), genoux en IK
  const legs = [['fl', 1, S.L / 2, shZ], ['fr', -1, S.L / 2, shZ], ['bl', 1, -S.L / 2, hipZ], ['br', -1, -S.L / 2, hipZ]];
  for (const [key, side, f0, z0] of legs) {
    const fore = f0 > 0, off = P[key], g = 20 + legs.findIndex((l) => l[0] === key);
    const root = B([side * S.w, f0 * 0.92, z0 - (fore ? S.chestR : S.bodyR) * 0.35]);
    let foot;
    if (lie) foot = mix([side * S.w, f0 + (fore ? 1.6 : 1.2), off[1] + 0.4], [side * S.w, f0 + off[0], off[1]], 1 - lie);
    else foot = [side * S.w * 0.95, f0 + off[0] + P.lunge * 0.3, off[1]];
    const total = Math.max(1, root[2]);
    if (fore) {
      const elbow = add(root, [0, -0.5, -total * 0.3]);
      const l = (total * 0.7) / 2 * 1.1, knee = ik(elbow, foot, l, l, [0, 1, 0]);
      parts.push({ a: root, b: elbow, r1: S.legR * 1.7, r2: S.legR * 1.3, ramp: coat, group: g, tex: grain() });
      parts.push({ a: elbow, b: knee, r1: S.legR * 1.2, r2: S.legR, ramp: L.legs || coat, group: g });
      parts.push({ a: knee, b: foot, r1: S.legR * 0.9, r2: S.legR * 0.8, ramp: L.legs || coat, group: g });
    } else {
      const stifle = add(root, [0, 1 + off[0] * 0.25, -total * 0.42]);
      const l = (total * 0.6) / 2 * 1.12, hock = ik(stifle, foot, l, l, [0, -1, 0]);
      parts.push({ a: root, b: stifle, r1: S.legR * 2.1, r2: S.legR * 1.4, ramp: coat, group: g, tex: grain() });
      parts.push({ a: stifle, b: hock, r1: S.legR * 1.3, r2: S.legR * 0.9, ramp: L.legs || coat, group: g });
      parts.push({ a: hock, b: foot, r1: S.legR * 0.85, r2: S.legR * 0.8, ramp: L.legs || coat, group: g });
    }
    if (S.foot === 'hoof') parts.push({ a: add(foot, [0, 0.1, 0.5]), b: add(foot, [0, 0.35, 0.05]), r1: S.legR * 0.95, r2: S.legR * 1.05, ramp: L.hoof || R.HOOF, group: g });
    else if (S.foot === 'paw') parts.push({ a: add(foot, [0, 0.5, 0.45]), r1: S.legR * 1.1, ramp: L.legs || coat, group: g });
  }

  // corps
  if (S.body) S.body(parts, B, hb, sb, P, L);
  else {
    parts.push({ a: B(hb), b: B(sb), r1: S.bodyR, r2: S.chestR, ramp: coat, group: 1, tex: bodyTex });
    parts.push({ a: B(add(hb, [0, -0.2, 0.1])), r1: S.bodyR * 1.02, ramp: coat, group: 1, tex: bodyTex }); // croupe
  }
  if (S.udder && !L.male && !L.young) parts.push({ a: B(add(hb, [0, 1.6, -S.bodyR * 0.75])), r1: 1.15, ramp: R.PINK, group: 1 }); // pis
  if (L.saddle) {
    const m = mix(hb, sb, 0.55);
    parts.push({ a: B(add(m, [0, -1, S.bodyR * 0.55])), b: B(add(m, [0, 1, S.bodyR * 0.6])), r1: S.bodyR * 0.62, ramp: R.SADDLE, group: 2,
      tex: (p) => (heightOn(p) < -0.1 ? null : heightOn(p) < 0.35 ? C.RED[p.shade] : p.t > 0.85 ? 3 : p.shade) }); // selle sur couverture rouge
    parts.push({ a: B(add(m, [0, 0.2, -S.bodyR * 0.2])), b: B(add(m, [0, 0.2, -S.bodyR * 1.1])), r1: 0.35, ramp: R.SADDLE, group: 2 }); // sangle
  }

  // cou et tête
  const N = S.neck, nb = B(add(sb, [0, N.f, N.z]));
  const restHead = add(nb, [0, Math.cos(N.up) * N.len, Math.sin(N.up) * N.len]);
  const grazeHead = [0, S.L / 2 + N.f + N.len * 0.95, S.headR * 0.9 + 0.4];
  let head = mix(restHead, grazeHead, P.eat);
  head = add(head, [0, -P.headUp * 0.6, P.headUp * 1.4]);
  if (lie) head = add(head, [0, 0, -lie * (S.lieDrop || 0)]);
  const hp = lerp(N.pitch || 0, 1.05, P.eat) - P.headUp * 0.5 + (S.attack.headPitch || 0) * (P.kick || 0);
  const hc = Math.cos(hp), hs = Math.sin(hp), tw = P.turn;
  const H = (v) => { const r = rotZ([v[0] * k, v[1] * k, v[2] * k], tw); return add(head, [r[0], r[1] * hc + r[2] * hs, -r[1] * hs + r[2] * hc]); };
  if (N.len > 0.5) {
    parts.push({ a: nb, b: H([0, -S.headR * 0.4, -0.3]), r1: N.r1, r2: N.r2, ramp: coat, group: 3, tex: S.neckTex ? S.neckTex(L) : grain() });
  }
  if (S.mane && L.mane) { // crinière : mèches le long du dessus du cou
    const a0 = add(nb, [0, -0.6, N.r1 * 0.8]), a1 = H([0, -S.headR * 0.9, 1.1]);
    for (let i = 0; i < 5; i++) parts.push({ a: mix(a0, a1, i / 4), r1: 0.75 - i * 0.05, ramp: L.mane, group: 7, tex: grain(41) });
  }
  if (L.collar) parts.push({ a: H([0, -S.headR * 0.9, -0.6]), r1: N.r2 * 1.05, ramp: R.COLLAR, group: 3, tex: (p) => (Math.abs(heightOn(p)) < 0.35 ? (hash(p.x, 0, 3) < 0.15 ? C.GOLD[3] : p.shade) : null) });
  S.head(parts, H, P, L, 4);

  // queue
  const tr = B(add(hb, [0, -S.bodyR * 0.75, S.bodyR * 0.35]));
  S.tail(parts, tr, P, L);

  if (P.blood) bleed(parts);
  rollParts(parts, P.roll, S.bodyR + S.w);
  return parts;
}

const up = (Rm, s) => Rm[Math.min(3, s + 1)];
const eyes = (parts, H, x, f, z, r = 0.42, g = 5, ramp = EYE) => { for (const sd of [-1, 1]) parts.push({ a: H([sd * x, f, z]), r1: r, ramp, group: g }); };

// ---------------------------------------------------------------- cerf / biche / faon
const DEER = {
  headK: 1.25,
  L: 9, hipZ: 11, shZ: 11.6, bodyR: 2.9, chestR: 3.1, w: 1.5, legR: 0.62, foot: 'hoof', lieDrop: 3,
  stride: 2.4, lift: 1.4,
  neck: { f: 1.6, z: 1.4, len: 6, up: 1.1, r1: 1.6, r2: 1.2, pitch: 0.25 },
  headR: 1.6,
  attack: { wind: { headUp: 0.8, lunge: -0.6, eat: 0 }, hit: { eat: 0.55, lunge: 1.4, kick: 1 }, headPitch: 0.4 },
  head(parts, H, P, L, g) {
    const c = L.coat;
    parts.push({ a: H([0, 0, 0]), r1: 1.6, ramp: c, group: g, tex: grain() });
    parts.push({ a: H([0, 0.8, -0.3]), b: H([0, 2.8, -0.9]), r1: 1.15, r2: 0.75, ramp: c, group: g, tex: (p) => (heightOn(p) < -0.5 ? up(R.CREAM, p.shade) : p.shade) });
    parts.push({ a: H([0, 3.3, -0.85]), r1: 0.5, ramp: NOSE, group: g });
    eyes(parts, H, 0.95, 1, 0.35);
    for (const sd of [-1, 1]) parts.push({ a: H([sd * 0.9, -0.4, 1.1]), b: H([sd * 2.6, -0.9, 2]), r1: 0.6, r2: 0.35, ramp: c, group: 6 + (sd > 0 ? 1 : 0), tex: (p) => (front(p, 0.4) ? up(R.CREAM, Math.min(2, p.shade)) : p.shade) });
    if (L.antlers) {
      const A = R.HORN, n = L.antlers; // 1 : dagues, 2 : bois ramifiés, 3 : grand cerf
      for (const sd of [-1, 1]) {
        const b0 = H([sd * 0.6, -0.3, 1.3]), b1 = H([sd * (1.2 + n * 0.5), -1.2, 3 + n * 1.2]), b2 = H([sd * (1.6 + n * 0.9), -1.4 - n * 0.2, 4.6 + n * 1.8]);
        parts.push({ a: b0, b: b1, r1: 0.42, r2: 0.34, ramp: A, group: 8 });
        if (n > 1) {
          parts.push({ a: b1, b: b2, r1: 0.34, r2: 0.2, ramp: A, group: 8 });
          parts.push({ a: H([sd * (0.9 + n * 0.3), -0.8, 2.2 + n * 0.5]), b: H([sd * (1 + n * 0.4), 0.8, 3.2 + n * 0.8]), r1: 0.3, r2: 0.16, ramp: A, group: 8 });
          parts.push({ a: b1, b: H([sd * (1.4 + n * 0.4), -0.2, 4.2 + n * 1.4]), r1: 0.28, r2: 0.14, ramp: A, group: 8 });
        }
        if (n > 2) parts.push({ a: b2, b: H([sd * (2.4 + n * 0.8), -2.6, 6.4 + n * 1.6]), r1: 0.22, r2: 0.12, ramp: A, group: 8 });
      }
    }
  },
  tail(parts, r, P, L) {
    parts.push({ a: r, b: add(r, [0, -0.9, 0.6 + P.tail * 0.6]), r1: 0.7, r2: 0.5, ramp: R.CREAM, group: 9 });
  },
  bodyTex: (L) => (p) => {
    if (heightOn(p) < -0.45) return up(R.CREAM, p.shade);
    if (L.spots && heightOn(p) > 0.1 && hash(p.x, p.y, 77) < 0.12) return R.CREAM[3]; // faon tacheté
    return grain()(p);
  },
};

// ---------------------------------------------------------------- sanglier / marcassin
const BOAR = {
  headK: 1.1,
  L: 7.5, hipZ: 7.4, shZ: 8.2, bodyR: 3.1, chestR: 3.6, w: 1.6, legR: 0.62, foot: 'hoof', lieDrop: 1,
  stride: 1.8, lift: 1.1,
  neck: { f: 1.6, z: -0.6, len: 1.6, up: -0.2, r1: 2.6, r2: 2.2, pitch: 0.45 },
  headR: 2.2,
  attack: { wind: { lunge: -1.2, eat: 0.3, bob: -0.4 }, hit: { lunge: 2.2, eat: 0.2, headUp: 0.6, kick: 1 }, headPitch: -0.3 },
  head(parts, H, P, L, g) {
    const c = L.coat;
    parts.push({ a: H([0, -0.4, 0.2]), b: H([0, 3.2, -0.9]), r1: 2.2, r2: 1.1, ramp: c, group: g, tex: grain(31) });
    parts.push({ a: H([0, 3.6, -1]), b: H([0, 4.1, -1.05]), r1: 0.95, ramp: R.SNOUT, group: g, tex: (p) => (p.t > 0.6 && Math.abs(p.ex) < 0.6 ? 0 : p.shade) });
    eyes(parts, H, 1.1, 1.2, 0.5, 0.35);
    for (const sd of [-1, 1]) {
      parts.push({ a: H([sd * 1.2, -0.6, 1.6]), b: H([sd * 1.8, -0.8, 2.8]), r1: 0.55, r2: 0.15, ramp: c, group: 6 + (sd > 0 ? 1 : 0) });
      if (L.tusks) parts.push({ a: H([sd * 0.9, 2.8, -1.4]), b: H([sd * 1.4, 3.1, 0.1 + L.tusks * 0.3]), r1: 0.3, r2: 0.12, ramp: C.BONE, group: 5 });
    }
    // crinière hérissée sur la nuque
    for (let i = 0; i < 4; i++) parts.push({ a: H([0, -1.4 - i * 0.9, 1.6 - i * 0.15]), r1: 0.7, ramp: C.FUR_DARK, group: 2, tex: grain(33) });
  },
  tail(parts, r, P, L) {
    parts.push({ a: r, b: add(r, [P.tail * 0.6, -0.5, -1.6]), r1: 0.3, r2: 0.2, ramp: L.coat, group: 9 });
    parts.push({ a: add(r, [P.tail * 0.6, -0.5, -1.9]), r1: 0.4, ramp: C.FUR_DARK, group: 9 });
  },
  bodyTex: (L) => (p) => {
    if (L.stripes && heightOn(p) > -0.3 && (((p.ex / p.r + 1) * 3) | 0) % 2 === 0) return up(R.CREAM, Math.min(1, p.shade)); // marcassin rayé
    if (heightOn(p) > 0.75 && hash(p.x, p.y, 35) < 0.4) return C.FUR_DARK[Math.min(2, p.shade + 1)]; // soies du dos
    return grain(31)(p);
  },
};

// ---------------------------------------------------------------- loup / chien
const WOLF = {
  headK: 1.3,
  L: 7.6, hipZ: 8.6, shZ: 9.2, bodyR: 2.2, chestR: 2.7, w: 1.25, legR: 0.55, foot: 'paw', lieDrop: 2.5,
  stride: 2.2, lift: 1.3,
  neck: { f: 1.5, z: 0.6, len: 3.2, up: 0.55, r1: 2.1, r2: 1.6, pitch: 0.1 },
  headR: 1.7,
  attack: { wind: { lunge: -1, headUp: 0.4, jaw: 0.8, bob: -0.5 }, hit: { lunge: 2.4, headUp: -0.1, jaw: 0.1, bob: 0.6, kick: 1 }, headPitch: 0.2 },
  head(parts, H, P, L, g) {
    const c = L.coat;
    parts.push({ a: H([0, 0, 0]), r1: 1.7, ramp: c, group: g, tex: grain() });
    const jo = P.jaw * 0.9;
    parts.push({ a: H([0, 1, -0.3]), b: H([0, 3.2, -0.6]), r1: 1, r2: 0.65, ramp: c, group: g, tex: (p) => (heightOn(p) < -0.3 ? up(L.belly || c, p.shade) : p.shade) });
    parts.push({ a: H([0, 1.2, -1]), b: H([0, 2.9, -1.2 - jo]), r1: 0.6, r2: 0.45, ramp: L.belly || c, group: g });
    if (P.jaw > 0.3) parts.push({ a: H([0, 2, -1 - jo * 0.4]), r1: 0.6, ramp: R.MOUTH, group: g });
    parts.push({ a: H([0, 3.5, -0.55]), r1: 0.42, ramp: NOSE, group: g });
    eyes(parts, H, 0.85, 1.1, 0.45, 0.38, 5, L.glow ? C.EMBER : EYE);
    for (const sd of [-1, 1]) {
      if (L.floppy) parts.push({ a: H([sd * 1.1, -0.2, 1]), b: H([sd * 1.8, 0.2, -0.6]), r1: 0.65, r2: 0.45, ramp: L.ear || c, group: 6 + (sd > 0 ? 1 : 0) });
      else parts.push({ a: H([sd * 0.9, -0.3, 1.2]), b: H([sd * 1.1, -0.5, 2.9]), r1: 0.7, r2: 0.12, ramp: c, group: 6 + (sd > 0 ? 1 : 0), tex: (p) => (front(p, 0.4) ? up(L.belly || c, Math.min(1, p.shade)) : p.shade) });
    }
  },
  tail(parts, r, P, L) {
    const t = P.tail, end = add(r, [t * 1.6, -2.8, -2.6 + Math.max(0, t) * 3.6 + (L.curl ? 4 : 0)]);
    parts.push({ a: r, b: end, r1: L.curl ? 0.7 : 0.9, r2: L.curl ? 0.6 : 1.1, ramp: L.coat, group: 9, tex: (p) => (p.t > 0.8 && L.tip ? up(L.tip, p.shade) : grain()(p)) });
  },
  neckTex: (L) => (p) => (L.belly && front(p, 0.3) && heightOn(p) < 0.2 ? up(L.belly, p.shade) : grain()(p)), // collerette claire
};

// ---------------------------------------------------------------- mouton / agneau
const SHEEP = {
  headK: 1.2,
  L: 6.4, hipZ: 7.4, shZ: 7.6, bodyR: 3.2, chestR: 3.2, w: 1.35, legR: 0.48, foot: 'hoof', lieDrop: 1.5,
  stride: 1.6, lift: 1,
  neck: { f: 1.6, z: 0.6, len: 2.4, up: 0.6, r1: 1.8, r2: 1.4, pitch: 0.4 },
  headR: 1.4,
  attack: { wind: { lunge: -1.4, eat: 0.4, bob: -0.3 }, hit: { lunge: 1.8, eat: 0.35, kick: 1 }, headPitch: 0.2 },
  body(parts, B, hb, sb, P, L) {
    // toison : grappe de boules de laine
    const wl = L.coat, tex = (p) => (hash(p.x >> 1, p.y >> 1, 61) < 0.25 ? Math.max(0, p.shade - 1) : hash(p.x, p.y, 62) > 0.9 ? Math.min(3, p.shade + 1) : p.shade);
    parts.push({ a: B(hb), b: B(sb), r1: 3.1, r2: 3.1, ramp: wl, group: 1, tex });
    for (let i = 0; i < 7; i++) {
      const u = i / 6, sd = i % 2 ? 1 : -1;
      parts.push({ a: B(add(mix(hb, sb, u), [sd * 1.2, 0, 1.6 + (i % 3) * 0.3])), r1: 2.2, ramp: wl, group: 1, tex });
    }
    parts.push({ a: B(add(hb, [0, -0.8, 0.4])), r1: 2.8, ramp: wl, group: 1, tex });
  },
  head(parts, H, P, L, g) {
    const f = L.face || R.FACE;
    parts.push({ a: H([0, -0.6, 0.8]), r1: 1.55, ramp: L.coat, group: g, tex: grain(61) }); // toupet
    parts.push({ a: H([0, 0, 0]), b: H([0, 2, -0.9]), r1: 1.25, r2: 0.8, ramp: f, group: g });
    eyes(parts, H, 0.8, 0.6, 0.4, 0.3, 5, [[200, 190, 150], [200, 190, 150], [230, 220, 180], [250, 240, 210]]);
    for (const sd of [-1, 1]) parts.push({ a: H([sd * 1, -0.1, 0.4]), b: H([sd * 2.4, -0.2, -0.1]), r1: 0.5, r2: 0.35, ramp: f, group: 6 + (sd > 0 ? 1 : 0) });
    if (L.horns) for (const sd of [-1, 1]) { // bélier : cornes enroulées
      const a0 = H([sd * 0.9, -0.6, 1]), a1 = H([sd * 2, -1.6, 1.2]), a2 = H([sd * 2.3, -0.6, -0.3]);
      parts.push({ a: a0, b: a1, r1: 0.65, r2: 0.55, ramp: R.HORN, group: 8 }, { a: a1, b: a2, r1: 0.55, r2: 0.35, ramp: R.HORN, group: 8 });
    }
  },
  tail(parts, r, P, L) { parts.push({ a: add(r, [0, 0.4, -0.4]), r1: 1, ramp: L.coat, group: 9 }); },
};

// ---------------------------------------------------------------- vache / taureau / veau
const COW = {
  headK: 1.25,
  L: 9.5, hipZ: 10.6, shZ: 10.8, bodyR: 3.6, chestR: 3.8, w: 1.8, legR: 0.75, foot: 'hoof', lieDrop: 2,
  stride: 1.7, lift: 1.1,
  neck: { f: 1.8, z: 0, len: 2.6, up: 0.2, r1: 2.6, r2: 2, pitch: 0.5 },
  headR: 2,
  attack: { wind: { lunge: -1.2, eat: 0.5, bob: -0.3 }, hit: { lunge: 2, eat: 0.4, headUp: 0.5, kick: 1 }, headPitch: -0.2 },
  head(parts, H, P, L, g) {
    const c = L.coat;
    parts.push({ a: H([0, -0.2, 0.3]), b: H([0, 2.6, -0.9]), r1: 1.75, r2: 1.25, ramp: c, group: g, tex: L.patches ? patchTex(L, 5) : grain() });
    parts.push({ a: H([0, 3.1, -1.2]), r1: 1.3, ramp: R.PINK, group: g, tex: (p) => (front(p, 0.7) && hash(p.x, p.y, 3) < 0.25 ? 0 : p.shade) });
    eyes(parts, H, 1.3, 0.8, 0.5, 0.36);
    for (const sd of [-1, 1]) {
      parts.push({ a: H([sd * 1.5, -0.5, 0.6]), b: H([sd * 2.9, -0.6, 0.4]), r1: 0.6, r2: 0.4, ramp: c, group: 6 + (sd > 0 ? 1 : 0) });
      if (L.horns) {
        const h1 = H([sd * (2 + L.horns * 0.5), -0.4, 1.6 + L.horns * 0.3]);
        parts.push({ a: H([sd * 1, -0.6, 1.3]), b: h1, r1: 0.45, r2: 0.34, ramp: R.HORN, group: 8 });
        parts.push({ a: h1, b: add(h1, [sd * 0.3, 0.6, 1 + L.horns * 0.4]), r1: 0.34, r2: 0.14, ramp: R.HORN, group: 8 });
      }
    }
    if (L.bell) parts.push({ a: H([0, -1.4, -2.2]), r1: 0.7, ramp: C.GOLD, group: 3 });
  },
  tail(parts, r, P, L) {
    const e = add(r, [P.tail * 1.4, -0.9, -5.6]);
    parts.push({ a: r, b: e, r1: 0.35, r2: 0.25, ramp: L.coat, group: 9 });
    parts.push({ a: add(e, [0, 0, -0.4]), r1: 0.6, ramp: L.patches ? R.PATCH : C.FUR_DARK, group: 9 });
  },
  bodyTex: (L) => (L.patches ? patchTex(L, 1) : grain()),
  udder: true,
};
// taches de vache : repérées sur la partie (axe et côté), pas sur l'écran
function patchTex(L, k) {
  return (p) => {
    const a = ((p.t * 3.2) | 0), b = (((p.ex / p.r + 1) * 2.2) | 0);
    if (hash(a + L.seed * 7, b + k * 13, 91) < 0.42 && hash(p.x >> 2, p.y >> 2, 92 + L.seed) < 0.8) return L.patches[p.shade];
    return grain()(p);
  };
}

// ---------------------------------------------------------------- cheval / poulain
const HORSE = {
  mane: true,
  headK: 1.2,
  L: 10, hipZ: 12.4, shZ: 13, bodyR: 3.1, chestR: 3.4, w: 1.6, legR: 0.62, foot: 'hoof', lieDrop: 4,
  stride: 2.8, lift: 1.6,
  neck: { f: 2, z: 1.6, len: 6.4, up: 0.95, r1: 2.2, r2: 1.4, pitch: 0.75 },
  headR: 1.6,
  attack: { wind: { lunge: -0.8, headUp: 1, pitch: -0.25, bob: 0.6 }, hit: { lunge: 1.6, headUp: 0.2, pitch: 0.08, kick: 1 }, headPitch: 0.3 },
  head(parts, H, P, L, g) {
    const c = L.coat;
    parts.push({ a: H([0, 0, 0.2]), b: H([0, 3.6, -0.4]), r1: 1.45, r2: 1.05, ramp: c, group: g,
      tex: (p) => (L.blaze && front(p, 0.5) && Math.abs(p.ex) < 0.9 && p.t > 0.15 ? up(R.CREAM, p.shade) : grain()(p)) });
    parts.push({ a: H([0, 3.9, -0.6]), r1: 1.05, ramp: L.muzzle || c, group: g, tex: (p) => (front(p, 0.8) && hash(p.x, p.y, 4) < 0.3 ? 0 : p.shade) });
    eyes(parts, H, 1.15, 0.8, 0.55, 0.38);
    for (const sd of [-1, 1]) parts.push({ a: H([sd * 0.7, -0.6, 1.2]), b: H([sd * 0.8, -0.4, 2.6]), r1: 0.48, r2: 0.12, ramp: c, group: 6 + (sd > 0 ? 1 : 0) });
    // toupet
    parts.push({ a: H([0, 0.2, 1.4]), b: H([0, 1.3, 0.9]), r1: 0.6, r2: 0.3, ramp: L.mane, group: 7 });
    if (L.bridle) for (const sd of [-1, 1]) parts.push({ a: H([sd * 1.1, 0.6, 0.4]), b: H([sd * 1.05, 3.5, -0.6]), r1: 0.22, ramp: R.SADDLE, group: 5 });
  },
  tail(parts, r, P, L) {
    const m = add(r, [P.tail * 0.8, -1.8, -1.2 + Math.max(0, P.tail) * 1.5]), e = add(r, [P.tail * 1.6, -2.2 - Math.max(0, P.tail) * 2, -6.2 + Math.max(0, P.tail) * 4]);
    parts.push({ a: r, b: m, r1: 0.8, r2: 1, ramp: L.mane, group: 9, tex: grain(41) });
    parts.push({ a: m, b: e, r1: 1, r2: 0.6, ramp: L.mane, group: 9, tex: grain(41) });
  },
  neckTex: (L) => (p) => (heightOn(p) > 0.35 && !front(p, 0.6) ? up(L.mane, Math.max(0, p.shade - 1)) : grain()(p)), // crinière
};

// ---------------------------------------------------------------- poule / coq / poussin
const HEN_ANIMS = ANIMAL_ANIMS;
function henPose(anim, t) {
  const p = { step: [0, 0], step2: [0, 0], bob: 0, peck: 0, wing: 0, tail: 0, lie: 0, roll: 0, blood: 0, lunge: 0, headUp: 0 };
  const ph = t * TAU, s = Math.sin(ph);
  switch (anim) {
    case 'idle': p.bob = Math.max(0, s) * 0.2; p.headUp = Math.sin(ph * 2) * 0.3; return p;
    case 'walk': p.step = [s * 1.2, Math.max(0, Math.cos(ph)) * 0.8]; p.step2 = [-s * 1.2, Math.max(0, -Math.cos(ph)) * 0.8]; p.bob = Math.abs(s) * 0.3; p.lunge = Math.cos(ph * 2) * 0.4; return p;
    case 'run': p.step = [s * 1.6, Math.max(0, Math.cos(ph)) * 1.2]; p.step2 = [-s * 1.6, Math.max(0, -Math.cos(ph)) * 1.2]; p.bob = Math.abs(s) * 0.6; p.wing = 0.6 + s * 0.4; p.lunge = 0.6; return p;
    case 'eat': p.peck = Math.max(0, Math.sin(ph + 0.3)); p.tail = 0.3; return p;
    case 'sleep': p.lie = 1; p.headUp = -0.4; return p;
    case 'attack': return keyed(() => henPose('idle', 0), [{ t: 0, p: {} }, { t: 0.4, p: { wing: 1, headUp: 0.6, lunge: -0.6 } }, { t: 0.6, p: { wing: 1, peck: 0.6, lunge: 1.2 } }, { t: 1, p: {} }], t);
    case 'hurt': p.wing = 1; p.headUp = 0.5; p.lunge = -0.4; return p;
    case 'die': p.roll = Math.min(1, t * 1.4); p.blood = t > 0.4 ? 1 : 0; p.wing = 0.4; return p;
  }
  return p;
}
function henParts(P, L) {
  const parts = [], c = L.coat, z0 = lerp(3.4, 2.2, P.lie) + P.bob, k = L.young ? 1.25 : 1;
  for (const sd of [-1, 1]) {
    const st = sd < 0 ? P.step : P.step2, foot = [sd * 0.8, 0.3 + st[0], st[1]];
    if (!P.lie) {
      const hip = [sd * 0.8, 0, z0 - 0.8], knee = ik(hip, foot, 1.5, 1.5, [0, 1, 0]);
      parts.push({ a: hip, b: knee, r1: 0.5, r2: 0.35, ramp: c, group: 20 + (sd > 0 ? 1 : 0) });
      parts.push({ a: knee, b: foot, r1: 0.25, ramp: R.BEAK, group: 20 + (sd > 0 ? 1 : 0) });
      parts.push({ a: foot, b: add(foot, [0, 0.9, 0]), r1: 0.22, ramp: R.BEAK, group: 20 + (sd > 0 ? 1 : 0) });
    }
  }
  const body = [0, P.lunge * 0.3, z0];
  parts.push({ a: add(body, [0, -0.8, 0.3]), b: add(body, [0, 1, 0.2]), r1: 2.1 * (L.young ? 0.9 : 1), r2: 1.8, ramp: c, group: 1, tex: grain(51) });
  for (const sd of [-1, 1]) parts.push({ a: add(body, [sd * 1.5, -0.2, 0.6 + P.wing * 0.8]), b: add(body, [sd * (1.7 + P.wing * 1.2), -1.6, 0.3 + P.wing * 1.6]), r1: 1.1, r2: 0.5, ramp: c, group: 2 + (sd > 0 ? 1 : 0), tex: (p) => Math.max(0, p.shade - (p.t > 0.6 ? 1 : 0)) });
  if (!L.young) {
    const tc = L.tailRamp || c;
    for (let i = -1; i <= 1; i++) parts.push({ a: add(body, [i * 0.4, -1.8, 0.8]), b: add(body, [i * 0.7, -2.9 - (L.male ? 0.8 : 0), 2.4 + (L.male ? 1.4 : 0) + P.tail - Math.abs(i) * 0.4]), r1: 0.6, r2: 0.2, ramp: tc, group: 9 });
  }
  const pk = P.peck, head = add(body, [0, 1.8 + pk * 1 + P.lunge * 0.4, 2.1 - pk * 3.2 + P.headUp * 0.6]);
  const H = (v) => add(head, [v[0] * k, v[1] * k, v[2] * k]);
  parts.push({ a: add(body, [0, 1.2, 1]), b: head, r1: 1, r2: 0.8, ramp: c, group: 3 });
  parts.push({ a: H([0, 0, 0]), r1: 1, ramp: c, group: 4 });
  parts.push({ a: H([0, 0.8, -0.1]), b: H([0, 1.6, -0.35]), r1: 0.35, r2: 0.1, ramp: R.BEAK, group: 4 });
  eyes(parts, H, 0.55, 0.45, 0.25, 0.25);
  if (!L.young) {
    const cs = L.male ? 1.5 : 1;
    for (let i = 0; i < 3; i++) parts.push({ a: H([0, 0.5 - i * 0.5, 0.9 + (i === 1 ? 0.3 : 0) * cs]), r1: 0.35 * cs, ramp: R.COMB, group: 5 });
    parts.push({ a: H([0, 0.7, -0.6]), r1: 0.3 * cs, ramp: R.COMB, group: 5 }); // barbillon
  }
  if (P.blood) bleed(parts);
  rollParts(parts, P.roll, 2.4);
  return parts;
}

// ---------------------------------------------------------------- registre
// Robes possibles par espèce (coat) ; le reste de l'apparence vient du sexe, de l'âge, du dressage.
const COATS = {
  deer: [R.DEER, R.DEER_RED],
  boar: [R.BOAR, R.BOAR_RED],
  wolf: [R.WOLF, R.WOLF_BROWN, R.WOLF_BLACK],
  dog: [R.DOG_TAN, R.DOG_BW, R.WOLF_BROWN, R.CREAM],
  sheep: [R.WOOL, R.WOOL, R.WOOL_DARK],
  cow: [R.COW, R.COW_BROWN, R.COW],
  horse: [R.HORSE_BAY, R.HORSE_CHESTNUT, R.HORSE_BLACK, R.HORSE_GREY, R.HORSE_PALE],
  chicken: [R.HEN, R.HEN_WHITE, R.HEN_BLACK],
};
const darker = (Rm) => Rm.map((c) => c.map((v) => Math.round(v * 0.55)));

function look(species, { coat = 0, young = false, male = false, tame = false, seed = 0 }) {
  const cs = COATS[species], c = cs[coat % cs.length];
  const L = { coat: c, young, male, tame, seed, scale: 1 };
  switch (species) {
    case 'deer': Object.assign(L, { scale: young ? 0.6 : male ? 1.05 : 0.95, antlers: male && !young ? 2 + (seed % 2) : 0, spots: young }); break;
    case 'boar': Object.assign(L, { scale: young ? 0.55 : male ? 1.05 : 0.95, tusks: male && !young ? 2 : young ? 0 : 1, stripes: young }); break;
    case 'wolf': Object.assign(L, { scale: young ? 0.6 : 1, belly: R.CREAM, tip: c === R.WOLF_BLACK ? null : R.FACE }); break;
    case 'dog': Object.assign(L, { scale: young ? 0.6 : 0.9, belly: R.CREAM, collar: !young, floppy: coat % 2 === 1, curl: coat === 3, ear: darker(c) }); break;
    case 'sheep': Object.assign(L, { scale: young ? 0.6 : 1, horns: male && !young, face: coat === 2 ? R.FACE : seed % 2 ? R.FACE : R.CREAM, legs: R.FACE }); break;
    case 'cow': Object.assign(L, { scale: young ? 0.6 : male ? 1.08 : 1, horns: young ? 0 : male ? 2 : 1, patches: coat === 0 ? R.PATCH : coat === 2 ? R.COW_BROWN : null, bell: tame && !young && !male }); break;
    case 'horse': Object.assign(L, { scale: young ? 0.65 : 1, mane: c === R.HORSE_GREY || c === R.HORSE_PALE ? R.CREAM : darker(c), blaze: seed % 3 === 0, saddle: tame && !young, bridle: tame && !young }); break;
    case 'chicken': Object.assign(L, { scale: young ? 0.55 : male ? 1.1 : 1, tailRamp: male ? R.TAIL_GREEN : null, coat: young ? ramp('#8a7a20', '#c8b030', '#f0d850', '#fff4a0') : c }); break;
  }
  return L;
}

function makeQuad(species, S, head) {
  return {
    anims: ANIMAL_ANIMS, headHeight: head, animal: true, coats: COATS[species].length,
    // ce qui change vraiment l'apparence (le reste est ignoré : moins de sprites à cuire)
    seeded: species === 'deer' || species === 'horse' || species === 'sheep' || species === 'cow', sexed: species !== 'horse' && species !== 'wolf' && species !== 'dog', harness: species === 'horse' || species === 'cow',
    pose: (anim, t) => quadPose(S, anim, t),
    parts: (P, L) => quad(S, P, L),
    animalLook: (o) => look(species, o),
    looks: [
      look(species, { coat: 0, male: true, seed: 1 }), look(species, { coat: 1, seed: 2 }), look(species, { coat: 2, young: true, seed: 3 }),
      look(species, { coat: 0, tame: true, seed: 4 }),
    ],
  };
}

export const deer = makeQuad('deer', DEER, 22);
export const boar = makeQuad('boar', BOAR, 13);
export const wolf = makeQuad('wolf', WOLF, 15);
export const dog = makeQuad('dog', WOLF, 14);
export const sheep = makeQuad('sheep', SHEEP, 13);
export const cow = makeQuad('cow', COW, 17);
export const horse = makeQuad('horse', HORSE, 24);
export const chicken = {
  anims: HEN_ANIMS, headHeight: 8, animal: true, coats: COATS.chicken.length, sexed: true, pose: henPose, parts: henParts, animalLook: (o) => look('chicken', o),
  looks: [look('chicken', { coat: 0, male: true }), look('chicken', { coat: 1 }), look('chicken', { coat: 2 }), look('chicken', { young: true })],
};
