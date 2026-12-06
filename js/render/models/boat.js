// Navires (charte BRAINLESS) : coque de bois en capsules, mât, vergue, voile carrée faite de
// bandes verticales gonflées par le vent, fanion en tête de mât. Trois usages :
//   war    : voile aux couleurs du royaume, boucliers le long du bord, rames, château arrière ;
//   trade  : voile de toile à bande colorée, caisses et ballots sur le pont ;
//   colony : voile de toile, tonneaux, sacs et une petite cabane de colons.
//   cannon : (poudre à canon) deux canons de fer de chaque bord, sabords cerclés de laiton.
// Apparence : M.boatLook({ kind, banner, cannon }) (banner = rampe hex du royaume).
import { ramp, hex } from '../raster.js';
import { TAU } from './common.js';

const R = {
  HULL: ramp('#2a170c', '#4a2c16', '#6e4424', '#946036'),
  DECK: ramp('#4a3018', '#7a5430', '#a87a48', '#cc9e68'),
  POLE: ramp('#2e1c0e', '#523218', '#7a4e2a', '#9c6c40'),
  CANVAS: ramp('#8f8470', '#c2b8a0', '#e6dcc4', '#fbf4e2'),
  ROPE: ramp('#4a3a22', '#6e5a36', '#94804e', '#b8a46c'),
  STEEL: ramp('#353b48', '#626b7c', '#9aa3b4', '#dfe5ee'),
  CRATE: ramp('#3a2410', '#664220', '#8e6434', '#b48650'),
  CLOTH: ramp('#3a1e2e', '#5e3048', '#864a68', '#ac6a8a'),
  IRON: ramp('#14161c', '#262a34', '#3e4452', '#5e6678'),
  GOLDEN: ramp('#6b4a10', '#b0851e', '#e0b23a', '#ffe07a'),
};

export const boat = {
  anims: {
    idle: { frames: 4, fps: 3 },   // à l'ancre : il tangue doucement
    sail: { frames: 4, fps: 5 },   // voile gonflée, fanion qui claque
    sink: { frames: 6, fps: 5, once: true },
  },
  looks: [], // apparence faite à la demande (boatLook)
  headHeight: 30,

  boatLook({ kind = 'trade', banner = ['#14213c', '#2a4474', '#3d62a0', '#5d88c8'], cannon = false }) {
    return { kind, sail: ramp(...banner), flagC: hex(banner[2]), scale: 1.2, cannon };
  },

  pose(anim, t) {
    const a = t * TAU;
    if (anim === 'sink') return { bob: -t * 14, roll: t * 0.9, belly: 0.5, flap: 0, sink: t };
    const sailing = anim === 'sail';
    return { bob: Math.sin(a) * (sailing ? 0.9 : 0.6), roll: Math.sin(a + 1) * 0.06, belly: sailing ? 2.6 + Math.sin(a * 2) * 0.4 : 0.8, flap: Math.sin(a * 2) * (sailing ? 2 : 1), sink: 0 };
  },

  parts(P, L) {
    const out = [], z0 = P.bob;
    // roulis : tout ce qui est haut penche sur le côté
    const at = (x, f, z) => [x + (z - 4) * P.roll, f, z + z0];
    const add = (a, b, r1, r2, ramp, tex, group) => out.push({ a: at(...a), b: b && at(...b), r1, r2, ramp, tex, group });
    const war = L.kind === 'war', trade = L.kind === 'trade';

    // ---- coque : ventre arrondi, deux bordés qui se rejoignent à la proue, pont
    add([0, -13, 4], [0, 12, 4.4], 5.2, 3.2, R.HULL, null, 1);
    add([-4.6, -13, 7], [-2.2, 10, 7], 1.5, 1.3, R.HULL, null, 1);
    add([4.6, -13, 7], [2.2, 10, 7], 1.5, 1.3, R.HULL, null, 1);
    add([-2.2, 10, 7], [0, 16, 9], 1.3, 0.9, R.HULL, null, 1);
    add([2.2, 10, 7], [0, 16, 9], 1.3, 0.9, R.HULL, null, 1);
    add([-4.6, -13, 7], [4.6, -13, 7], 1.5, 1.5, R.HULL, null, 1);
    add([0, -11, 6.4], [0, 9, 6.4], 3.6, 2.2, R.DECK, (p) => ((p.x + p.y) % 4 === 0 ? 1 : null) ?? p.shade, 2);
    // ---- château arrière (navires de guerre et de commerce)
    if (!L.kind || L.kind !== 'colony') add([-3, -12, 9.5], [3, -12, 9.5], 2.4, 2.4, war ? R.HULL : R.DECK, null, 3);

    // ---- mât, vergue, voile
    add([0, 1, 6], [0, 1, 32], 0.9, 0.8, R.POLE, null, 4);
    add([-10, 2, 28], [10, 2, 28], 0.8, 0.8, R.POLE, null, 4);
    for (let i = 0; i <= 8; i++) {
      const x = -9 + i * 2.25, k = 1 - (x / 9.5) ** 2;
      const f = 2.4 + P.belly * k;
      const band = (p) => {
        if (war) return p.t > 0.42 && p.t < 0.62 && i >= 3 && i <= 5 ? R.CANVAS[p.shade] : null; // emblème clair au centre
        return p.t > 0.38 && p.t < 0.6 ? L.sail[p.shade] : null; // bande aux couleurs du royaume
      };
      add([x, f - 0.6, 27], [x, f, 13], 1.35, 1.35, war ? L.sail : R.CANVAS, (p) => band(p) ?? p.shade, 5);
    }
    add([-9, 3, 13], [9, 3, 13], 0.6, 0.6, R.ROPE, null, 4);
    // fanion
    add([0, 1, 32.5], [0, -4.5, 32 + P.flap * 0.4], 0.9, 0.6, L.sail, null, 6);
    // cordages vers la proue
    add([0, 2, 30], [0, 15, 9.5], 0.35, 0.35, R.ROPE, null, 7);

    if (war) {
      // boucliers le long du bord, rames
      for (let k = 0; k < 4; k++) {
        const f = -9 + k * 5;
        for (const s of [-1, 1]) {
          add([s * (4.8 - (f > 4 ? 1.2 : 0)), f, 8], null, 1.7, 1.7, k % 2 ? L.sail : R.STEEL, (p) => (p.nz > 0.85 ? 3 : p.shade), 8 + k);
          if (!L.cannon) add([s * 5, f + 1.5, 6.5], [s * 10, f + 0.5 + P.flap * 0.3, 1], 0.45, 0.45, R.POLE, null, 12); // rames (les galions à canons n'en ont plus)
        }
      }
      // éperon de proue
      add([0, 15, 4], [0, 19, 3.5], 1.2, 0.6, R.STEEL, null, 13);
      if (L.cannon) {
        // canons : fût de fer qui dépasse du bordé, bouche cerclée, recul au tir (P.recoil)
        for (const f of [-8.5, -2.5, 3.5]) for (const s of [-1, 1]) {
          const r = P.recoil || 0;
          add([s * (2.6 - r), f, 7.2], [s * (9.2 - r), f, 7.9], 1.45, 1.2, R.IRON, (p) => (p.t > 0.8 ? 3 : p.shade), 18);
          add([s * (9.4 - r), f, 7.9], null, 1.3, 1.3, R.GOLDEN, (p) => (p.nx * s > 0.75 ? 0 : p.shade), 19);
        }
      }
    } else if (trade) {
      // caisses et ballots
      add([-1.6, 6, 8.6], null, 1.9, 1.9, R.CRATE, (p) => (Math.abs(p.ex) < 0.5 || Math.abs(p.ey) < 0.5 ? 0 : p.shade), 14);
      add([1.7, 5, 8.4], null, 1.7, 1.7, R.CLOTH, null, 15);
      add([1.4, -5, 8.6], null, 1.9, 1.9, R.CRATE, (p) => (Math.abs(p.ex) < 0.5 ? 0 : p.shade), 16);
      add([-1.6, -6, 8.3], null, 1.6, 1.6, R.CANVAS, null, 17);
    } else {
      // colons : tonneaux, sacs, petite cabane de toile
      add([-1.8, 6, 7.8], [-1.8, 6, 10], 1.5, 1.5, R.CRATE, (p) => (p.t > 0.45 && p.t < 0.6 ? 0 : p.shade), 14);
      add([1.8, 5.5, 7.8], [1.8, 5.5, 10], 1.5, 1.5, R.CRATE, (p) => (p.t > 0.45 && p.t < 0.6 ? 0 : p.shade), 15);
      add([-2.6, -7, 9], [2.6, -7, 9], 2.4, 2.4, R.CANVAS, null, 16);
      add([0, -7, 11.5], null, 1.4, 1.4, L.sail, null, 17);
    }
    return out;
  },
};

// exemples pour la planche (tools/sheet.mjs boat)
boat.looks = ['war', 'trade', 'colony', 'war'].map((kind, i) => boat.boatLook({ kind, banner: ['#3a0a10', '#8a1626', '#c42838', '#ec5a5e'], cannon: i === 3 }));
