// Architecture des peuples (moteur de volumes, charte BRAINLESS). Chaque peuple a sa maison
// et sa grande salle (le cœur du village), plus un chantier commun pendant la construction.
//  Royaume  : colombages et crépi, chaume ; mairie à toit d'ardoise et étendard
//  Shogunat : minka aux murs de papier (shoji) sous un grand toit de chaume ; salle à deux toits
//  Gobelins : huttes rondes de terre sous un cône de chaume, totems de crânes
//  Orcs     : longues maisons de planches noires sous des peaux tendues, défenses et pieux
//  Ours     : cabanes de rondins sous des bardeaux, bois de cerf
// Une maison tient sur une case (16 unités). Repère : u, v au sol, z en haut.
import { ramp, hash, hex } from './raster.js';
import { box, cylinder, cone, capsule, gable, gableWall, pyramid, renderSolids } from './solids.js';

const PLASTER = ramp('#8f7f62', '#c2b08a', '#e3d4ae', '#f6ecd0');
const TIMBER = ramp('#2e1c10', '#4a2e1a', '#6b4426', '#8a5c36');
const STONE = ramp('#3f434b', '#5e636e', '#808590', '#a7acb5');
const THATCH = ramp('#6e5420', '#a3812f', '#cfa94a', '#ead37a');
const SLATE = ramp('#252b38', '#3a4558', '#526079', '#7083a0');
const SHINGLE = ramp('#2e1a10', '#4a2c1a', '#6b4226', '#8c5a36');
const KAWARA = ramp('#1e2026', '#30343c', '#464b56', '#626874');
const DOOR = ramp('#24160c', '#3b2414', '#5a3a20', '#7a5233');
const WOOD = ramp('#3d2614', '#5e3d22', '#86593a', '#a87a52');
const DARKWOOD = ramp('#1a120c', '#2c1e14', '#40301e', '#58422a');
const MUD = ramp('#4a3220', '#6e4c30', '#8e6a44', '#ae8a5e');
const HIDE = ramp('#3a2414', '#5e3c22', '#7e5632', '#9e7446');
const LOGS = ramp('#3a2414', '#5a3a20', '#7e5530', '#9e7442');
const BONE = ramp('#6e6450', '#a89a7c', '#d8ccb0', '#f6eedc');
const LACQ = ramp('#4a0c14', '#8a1626', '#c42838', '#ec5a5e');
const BLUE = ramp('#1a2a4a', '#2a4474', '#3d62a0', '#5d88c8');
const GOLD = ramp('#6b4a10', '#b0851e', '#e0b23a', '#ffe07a');
const SHUTTER = ramp('#1c3a26', '#2a5636', '#3c7448', '#5a9462');
const INTERIOR = [hex('#0c0806'), hex('#17100b'), hex('#221810'), hex('#2e2116')];
const GLASS = hex('#1b2438'), GLINT = hex('#9fb6d8');

// Mur d'une boîte : matière + porte (face 'l' = côté +v) + fenêtres.
// style : plaster | paper | planks | logs | stone
function wall(style, W, H, { door = [-2, 1.6, 6.5], windows = [], base = 0 } = {}) {
  return (q) => {
    const f = q.face;
    if (f === 't') return Math.max(0, q.shade - 1);
    const a = f === 'l' ? q.u : q.v, z = q.z;
    if (f === 'l' && door && a >= door[0] && a <= door[1] && z <= door[2]) {
      if (a - door[0] < 0.7 || door[1] - a < 0.7 || door[2] - z < 0.7) return TIMBER[Math.max(0, q.shade - 1)];
      return DOOR[((a * 2) | 0) % 3 === 0 ? Math.max(0, q.shade - 1) : q.shade];
    }
    for (const [wf, a0, a1, z0, z1] of windows) {
      if (wf !== f || a < a0 || a > a1 || z < z0 || z > z1) continue;
      if (a - a0 < 0.6 || a1 - a < 0.6 || z - z0 < 0.6 || z1 - z < 0.6) return TIMBER[q.shade >= 2 ? 2 : 1];
      return (((a - z) * 1.1) % 4 + 4) % 4 < 0.7 ? GLINT : GLASS;
    }
    const corner = Math.abs(a) > W - 1.2;
    if (z < base) { // soubassement de pierre
      const row = Math.floor(z / 2.4), aa = a + (row & 1) * 1.6;
      return STONE[(z / 2.4 - row < 0.25 || ((aa % 3.2) + 3.2) % 3.2 < 0.4) ? Math.max(0, q.shade - 1) : q.shade];
    }
    if (style === 'plaster') {
      if (corner || Math.abs(z - H + 0.6) < 0.6 || Math.abs(z - base - 0.4) < 0.5) return TIMBER[q.shade];
      if (Math.abs(a - (a > 0 ? 1 : -1) * (W * 0.5) - (z - base) * 0.35) < 0.5 && z > base) return TIMBER[q.shade]; // croix de Saint-André
      return q.shade;
    }
    if (style === 'paper') { // shoji : panneaux blancs dans un cadre de bois sombre
      if (corner || z - base < 0.8 || H - z < 0.8 || ((a + 40) % 3.4) < 0.45 || Math.abs((z - base) % 3) < 0.35) return DARKWOOD[q.shade];
      return q.shade;
    }
    if (style === 'planks') return ((a + 20) % 2.4) < 0.45 || corner ? Math.max(0, q.shade - 1) : q.shade;
    if (style === 'logs') { // rondins horizontaux, bouts ronds aux coins
      const row = Math.floor(z / 1.8), fr = z / 1.8 - row;
      if (corner) return fr < 0.5 ? Math.min(3, q.shade + 1) : Math.max(0, q.shade - 1);
      return fr < 0.22 ? Math.max(0, q.shade - 1) : fr > 0.75 ? Math.min(3, q.shade + 1) : q.shade;
    }
    if (style === 'stone') {
      const row = Math.floor(z / 3), aa = a + (row & 1) * 2;
      return z / 3 - row < 0.25 || ((aa % 4) + 4) % 4 < 0.5 ? Math.max(0, q.shade - 1) : q.shade;
    }
    return q.shade;
  };
}

// Murs ronds de terre (huttes gobelines), avec une porte sombre tournée vers la caméra.
function mudWall(R) {
  return (q) => {
    if (q.u > 1.5 && q.v > 1.5 && Math.abs(q.u - q.v) < 3.2 && q.z < 6 - Math.max(0, Math.abs(q.u - q.v) - 2)) return INTERIOR[q.z < 1.5 ? 0 : 1];
    if (hash(q.x, q.y, 3) < 0.12) return Math.max(0, q.shade - 1);
    if (Math.abs((q.z % 3) - 1.5) < 0.3 && hash(q.x >> 1, q.y, 4) < 0.5) return Math.max(0, q.shade - 1); // couches de torchis
    return q.shade;
  };
}

const solid = (prims) => renderSolids(prims, 96, 120, 48, 92);
const pole = (u, v, z0, z1, r = 0.45, R = WOOD) => capsule([u, v, z0], [u, v, z1], r, R);
const flag = (u, v, z, color) => [pole(u, v, z, z + 12, 0.45, WOOD), { ...box(u + 0.5, u + 6, v - 0.3, v + 0.3, z + 7.5, z + 11.5, color), smooth: true }];

// ---------------------------------------------------------------- par peuple
const BUILD = {
  knight: {
    house: (v) => {
      const W = 6.5, H = 8.5, roof = v % 2 ? THATCH : SHINGLE;
      return [
        box(-W, W, -W, W, 0, H, PLASTER, wall('plaster', W, H, { base: 1.6, windows: [['r', -2, 2, 3.5, 6.5], ['l', 3, 5.5, 3.5, 6.5]] })),
        gable({ axis: 'u', a0: -W - 1.6, a1: W + 1.6, hw: W + 2, zb: H, rh: 7.5, ramp: roof, kind: v % 2 ? 'thatch' : 'shingle' }),
        gableWall({ axis: 'u', a0: -W, a1: W, hw: W + 2, zb: H, rh: 7.5, wall: H, w: W, ramp: PLASTER, mat: wall('plaster', W, 99, { door: null }) }),
        box(2.5, 4.5, -4, -2, H + 2, H + 9, STONE), // cheminée
      ];
    },
    hall: () => {
      const W = 8.5, H = 12;
      return [
        box(-W, W, -W, W, 0, H, PLASTER, wall('plaster', W, H, { base: 3, door: [-2.4, 2.4, 7.5], windows: [['l', -7, -4, 4, 7.5], ['l', 4, 7, 4, 7.5], ['r', -6, -3, 4, 7.5], ['r', 3, 6, 4, 7.5]] })),
        gable({ axis: 'v', a0: -W - 2, a1: W + 2, hw: W + 2, zb: H, rh: 10, ramp: SLATE, kind: 'slate' }),
        gableWall({ axis: 'v', a0: -W, a1: W, hw: W + 2, zb: H, rh: 10, wall: H, w: W, ramp: PLASTER, mat: wall('plaster', W, 99, { door: null }) }),
        ...flag(0, -1, H + 9, BLUE),
      ];
    },
  },
  samurai: {
    house: () => {
      const W = 6, H = 9.5;
      return [
        box(-W - 0.8, W + 0.8, -W - 0.8, W + 0.8, 0, 1.2, STONE),
        box(-W, W, -W, W, 1.2, H, PLASTER, wall('paper', W, H, { base: 1.2, door: [-2.4, 2.4, 6.5] })),
        gable({ axis: 'u', a0: -W - 2, a1: W + 2, hw: W + 2, zb: H - 0.3, rh: 8.5, thick: 2.6, ramp: THATCH, kind: 'thatch' }),
        gableWall({ axis: 'u', a0: -W, a1: W, hw: W + 2, zb: H - 0.3, rh: 8.5, thick: 2.6, wall: H, w: W, ramp: DARKWOOD }),
      ];
    },
    hall: () => {
      const W = 8, H = 12;
      return [
        box(-W - 1, W + 1, -W - 1, W + 1, 0, 1.4, STONE),
        box(-W, W, -W, W, 1.4, H, DARKWOOD, wall('planks', W, H, { base: 1.4, door: [-2.6, 2.6, 7] })),
        ...[[-W, -W], [W, -W], [-W, W], [W, W]].map(([a, b]) => capsule([a, b, 0], [a, b, H], 0.7, LACQ)), // piliers laqués
        pyramid(W + 2, H - 0.3, 5, 1.8, KAWARA),
        box(-W * 0.55, W * 0.55, -W * 0.55, W * 0.55, H + 4, H + 9, DARKWOOD, wall('planks', W * 0.55, 99, { door: null })),
        pyramid(W * 0.55 + 3, H + 8.8, 6, 2, KAWARA),
        capsule([0, 0, H + 14], [0, 0, H + 17], 0.5, GOLD),
      ];
    },
  },
  goblin: {
    house: (v) => [
      cylinder(0, 0, 6, 0, 8, MUD, mudWall(6), { bulge: 0.5 }),
      cone(0, 0, 7.6, 7.5, 16 + v, THATCH, (q) => ((((Math.atan2(q.v, q.u) * 6) % 1) + 1) % 1 < 0.12 ? Math.max(0, q.shade - 1) : q.shade)),
      capsule([0, 0, 15], [0.6, 0.4, 19], 0.4, WOOD),
    ],
    hall: () => [
      cylinder(0, 0, 8, 0, 10, MUD, mudWall(8), { bulge: 0.6 }),
      cone(0, 0, 9.8, 9.5, 22, THATCH, (q) => ((((Math.atan2(q.v, q.u) * 7) % 1) + 1) % 1 < 0.12 ? Math.max(0, q.shade - 1) : q.shade)),
      // totems de crânes de part et d'autre de l'entrée
      ...[[-6, 9], [9, -6]].flatMap(([u, v]) => [pole(u, v, 0, 13, 0.6, WOOD), capsule([u, v, 13.5], [u, v, 14.5], 1.4, BONE)]),
      ...flag(0, 0, 20, ramp('#1e2a08', '#3e5a10', '#6a8c1e', '#9cc54a')),
    ],
  },
  orc: {
    house: () => {
      const W = 6.5, H = 6.5;
      return [
        box(-W, W, -W * 0.8, W * 0.8, 0, H, DARKWOOD, wall('planks', W, H, { door: [-1.8, 1.8, 5.5] })),
        gable({ axis: 'u', a0: -W - 1.5, a1: W + 1.5, hw: W + 1, zb: H, rh: 7, thick: 2.4, ramp: HIDE, kind: 'hide' }),
        gableWall({ axis: 'u', a0: -W, a1: W, hw: W + 1, zb: H, rh: 7, wall: H, w: W * 0.8, ramp: DARKWOOD }),
        // défenses croisées au bout du faîtage
        capsule([W + 1.5, -1.6, H + 5], [W + 2.4, 1.6, H + 10], 0.6, BONE), capsule([W + 1.5, 1.6, H + 5], [W + 2.4, -1.6, H + 10], 0.6, BONE),
      ];
    },
    hall: () => {
      const W = 8.8, H = 9;
      return [
        box(-W, W, -W * 0.85, W * 0.85, 0, H, DARKWOOD, wall('planks', W, H, { door: [-2.4, 2.4, 7] })),
        gable({ axis: 'u', a0: -W - 2, a1: W + 2, hw: W, zb: H, rh: 9, thick: 2.6, ramp: HIDE, kind: 'hide' }),
        gableWall({ axis: 'u', a0: -W, a1: W, hw: W, zb: H, rh: 9, wall: H, w: W * 0.85, ramp: DARKWOOD }),
        // pieux et crânes devant l'entrée, grandes cornes au faîtage
        ...[-6, -3, 3, 6].map((a) => capsule([a, W + 1.4, 0], [a, W + 1.8, 6 + (a % 2 ? 1 : 0)], 0.6, WOOD)),
        capsule([-4.5, W + 1.6, 6.8], [-4.5, W + 1.6, 7.4], 1.2, BONE), capsule([4.5, W + 1.6, 6.8], [4.5, W + 1.6, 7.4], 1.2, BONE),
        capsule([W + 2, -1, H + 8], [W + 4, -5, H + 13], 0.8, BONE), capsule([W + 2, 1, H + 8], [W + 4, 5, H + 13], 0.8, BONE),
        ...flag(-W + 2, 0, H + 7, ramp('#2a1206', '#5a2a0e', '#8a4a1a', '#b8742c')),
      ];
    },
  },
  bear: {
    house: () => {
      const W = 6.3, H = 8;
      return [
        box(-W, W, -W, W, 0, H, LOGS, wall('logs', W, H, { door: [-2, 1.8, 6.4], windows: [['r', -2, 1.5, 3.5, 6]] })),
        gable({ axis: 'v', a0: -W - 1.8, a1: W + 1.8, hw: W + 1.8, zb: H, rh: 6.5, ramp: SHINGLE, kind: 'shingle' }),
        gableWall({ axis: 'v', a0: -W, a1: W, hw: W + 1.8, zb: H, rh: 6.5, wall: H, w: W, ramp: LOGS, mat: wall('logs', W, 99, { door: null }) }),
        // bois de cerf au-dessus de la porte
        capsule([-1.5, W + 0.6, H + 2], [-3.5, W + 0.8, H + 5], 0.4, BONE), capsule([1.5, W + 0.6, H + 2], [3.5, W + 0.8, H + 5], 0.4, BONE),
      ];
    },
    hall: () => {
      const W = 8.6, H = 10.5;
      return [
        box(-W, W, -W, W, 0, H, LOGS, wall('logs', W, H, { door: [-2.6, 2.6, 7.5], windows: [['r', -5, -2, 4, 7], ['r', 2, 5, 4, 7]] })),
        gable({ axis: 'v', a0: -W - 2.2, a1: W + 2.2, hw: W + 2, zb: H, rh: 8.5, ramp: SHINGLE, kind: 'shingle' }),
        gableWall({ axis: 'v', a0: -W, a1: W, hw: W + 2, zb: H, rh: 8.5, wall: H, w: W, ramp: LOGS, mat: wall('logs', W, 99, { door: null }) }),
        capsule([-2, W + 0.6, H + 3], [-5.5, W + 0.8, H + 8], 0.6, BONE), capsule([2, W + 0.6, H + 3], [5.5, W + 0.8, H + 8], 0.6, BONE),
        capsule([-4.2, W + 0.7, H + 5.5], [-5.5, W + 0.7, H + 4], 0.4, BONE), capsule([4.2, W + 0.7, H + 5.5], [5.5, W + 0.7, H + 4], 0.4, BONE),
        ...flag(0, -2, H + 7, ramp('#0e2a2c', '#1e5a5e', '#2e8288', '#5ab4b8')),
      ];
    },
  },
};

// Marché (commun à tous les peuples, aux couleurs du peuple) : deux étals sous des auvents
// rayés, marchandises sur le comptoir, caisses, tonneau et sacs.
const AWNING = {
  knight: BLUE, samurai: LACQ, goblin: ramp('#1e2a08', '#3e5a10', '#6a8c1e', '#9cc54a'),
  orc: ramp('#2a1206', '#5a2a0e', '#8a4a1a', '#b8742c'), bear: ramp('#0e2a2c', '#1e5a5e', '#2e8288', '#5ab4b8'),
};
const CLOTH = ramp('#8f7f62', '#c2b08a', '#e3d4ae', '#f6ecd0');
const FRUIT = [ramp('#4a0c14', '#8a1626', '#c42838', '#ec5a5e'), ramp('#6b4a10', '#b0851e', '#e0b23a', '#ffe07a'), ramp('#1c3a26', '#2a5636', '#3c7448', '#5a9462')];
function market(people) {
  const A = AWNING[people] || BLUE;
  // auvent rayé : une bande sur deux en toile claire
  const stripes = (axis) => (q) => ((((axis === 'u' ? q.u : q.v) + 20) / 2.2) | 0) % 2 ? CLOTH[q.shade] : A[q.shade];
  const stall = (axis, c) => {
    const P = [];
    const at = (a, w, z) => (axis === 'u' ? [a, c + w, z] : [c + w, a, z]);
    const bx = (a0, a1, w0, w1, z0, z1, R, mat) => (axis === 'u' ? box(a0, a1, c + w0, c + w1, z0, z1, R, mat) : box(c + w0, c + w1, a0, a1, z0, z1, R, mat));
    P.push(bx(-5.5, 5.5, -1.6, 1.6, 0, 4.2, WOOD, wall('planks', 5.5, 4.2, { door: null })));     // comptoir
    for (const a of [-5.5, 5.5]) for (const w of [-1.8, 3.2]) P.push(capsule(at(a, w, 0), at(a, w, 10.5 - (w > 0 ? 1.4 : 0)), 0.45, WOOD));
    P.push(bx(-6.6, 6.6, -2.6, 4, 9.2, 10, A, stripes(axis === 'u' ? 'u' : 'v')));                 // auvent
    for (let i = 0; i < 5; i++) P.push(capsule(at(-4 + i * 2, 0, 4.9), at(-4 + i * 2, 0.3, 5.3), 0.9, FRUIT[i % 3])); // fruits, pots
    return P;
  };
  return [
    box(-7, 7, -7, 7, 0, 0.5, STONE),
    ...stall('u', -2.5),
    ...stall('v', 3.5).map((p) => p),
    box(3.5, 6.5, -6.5, -3.5, 0.5, 3.5, WOOD, wall('planks', 1.5, 3.5, { door: null })),                 // caisse
    cylinder(-5, 5, 1.6, 0.5, 4.5, WOOD, (q) => (Math.abs(q.z - 1.5) < 0.3 || Math.abs(q.z - 3.6) < 0.3 ? Math.max(0, q.shade - 1) : q.shade)), // tonneau
    capsule([5.2, 4.6, 1.2], [5.2, 4.6, 2.2], 1.5, CLOTH), capsule([3.4, 5.6, 1], [3.4, 5.6, 1.8], 1.3, CLOTH), // sacs
  ];
}

// Chantier commun : poteaux, planches à mi-hauteur, échafaudage.
function site() {
  const W = 6.5, prims = [box(-W, W, -W, W, 0, 0.6, WOOD)];
  for (const [u, v] of [[-W, -W], [W, -W], [-W, W], [W, W]]) prims.push(pole(u, v, 0, 11, 0.6));
  prims.push(box(-W, W, W - 0.6, W, 0, 3.5, WOOD, wall('planks', W, 3.5, { door: null })), box(W - 0.6, W, -W, W, 0, 5, WOOD, wall('planks', W, 5, { door: null })));
  prims.push(capsule([-W, W, 8], [W, W, 8], 0.4, WOOD), capsule([W, -W, 8], [W, W, 8], 0.4, WOOD), capsule([-W, W, 3], [W, W, 9], 0.35, WOOD));
  prims.push(box(-2, 1, -2, 2, 0.6, 2.2, STONE)); // pierres en attente
  return solid(prims);
}

// ---------------------------------------------------------------- remparts
// Un pan de mur couvre sa case d'un bord à l'autre (les voisins se raccordent) ; la tour
// d'angle lance deux bouts de mur vers ses voisins ; la porte laisse passer (ouverte) ou
// se ferme de lourds battants pendant un siège.
// axe 'u' = le mur court le long de x (côté nord ou sud du village), 'v' = le long de y.
const HALF = 8;
const along = (axis, a0, a1, t, z0, z1, R, mat) => (axis === 'u' ? box(a0, a1, -t, t, z0, z1, R, mat) : box(-t, t, a0, a1, z0, z1, R, mat));
const at = (axis, a, w = 0) => (axis === 'u' ? [a, w] : [w, a]);

// palissade : rondins pointus serrés
function stakes(axis, a0, a1, { R = LOGS, r = 1.3, h = 9, jitter = 0, tip = 2.4, step = 2.5, seed = 1 } = {}) {
  const out = [];
  for (let a = a0 + r; a <= a1 - r + 0.01; a += step) {
    const hh = h + (jitter ? (hash(Math.round(a * 3), seed, 9) - 0.5) * jitter : 0);
    const [u, v] = at(axis, a);
    out.push(cylinder(u, v, r, 0, hh, R, (q) => (Math.abs(q.z - hh * 0.62) < 0.45 ? Math.max(0, q.shade - 1) : q.shade)));
    out.push(cone(u, v, r + 0.15, hh, hh + tip, R, null, 1.2));
  }
  return out;
}

const WALLS = {
  knight: {
    run: (axis, a0, a1) => {
      const H = 10, out = [along(axis, a0, a1, 2.2, 0, H, STONE, wall('stone', 99, H, { door: null }))];
      for (let a = Math.ceil(a0 / 4) * 4; a <= a1 - 1.5; a += 4) out.push(along(axis, a, a + 2, 2.2, H, H + 2, STONE));
      return out;
    },
    tower: () => {
      const W = 4.6, H = 15, out = [box(-W, W, -W, W, 0, H, STONE, wall('stone', W, H, { door: null, windows: [['l', -1, 1, 9, 12.5], ['r', -1, 1, 9, 12.5]] }))];
      for (const [u, v] of [[-W, -W], [W - 1.8, -W], [-W, W - 1.8], [W - 1.8, W - 1.8], [-0.9, -W], [-0.9, W - 1.8], [-W, -0.9], [W - 1.8, -0.9]]) out.push(box(u, u + 1.8, v, v + 1.8, H, H + 2.2, STONE));
      out.push(...flag(0, 0, H + 2, BLUE));
      return out;
    },
    gate: (axis, closed) => {
      const H = 12, out = [along(axis, -HALF, -4.5, 2.6, 0, H, STONE, wall('stone', 99, H, { door: null })), along(axis, 4.5, HALF, 2.6, 0, H, STONE, wall('stone', 99, H, { door: null })), along(axis, -4.5, 4.5, 2.6, 8.5, H, STONE, wall('stone', 99, H, { door: null }))];
      for (const a of [-HALF, -5, 3, 6]) out.push(along(axis, a, a + 2, 2.6, H, H + 2, STONE));
      if (closed) out.push(along(axis, -4.5, 4.5, 0.8, 0, 8.5, DOOR, (q) => ((((axis === 'u' ? q.u : q.v) + 20) % 2.2) < 0.4 ? Math.max(0, q.shade - 1) : q.shade)));
      return out;
    },
  },
  samurai: {
    run: (axis, a0, a1) => [
      along(axis, a0, a1, 2, 0, 1.6, STONE),
      along(axis, a0, a1, 1.6, 1.6, 8, PLASTER, (q) => (q.face !== 't' && q.z < 2.6 ? DARKWOOD[q.shade] : q.shade)),
      gable({ axis: axis === 'u' ? 'u' : 'v', a0, a1, hw: 3, zb: 8, rh: 2.4, thick: 1.4, ramp: KAWARA, kind: 'slate' }),
    ],
    tower: () => {
      const W = 4.4, H = 12;
      return [
        box(-W - 0.6, W + 0.6, -W - 0.6, W + 0.6, 0, 3, STONE, wall('stone', W, 3, { door: null })),
        box(-W, W, -W, W, 3, H, PLASTER, wall('paper', W, H, { door: null, base: 3 })),
        pyramid(W + 2, H - 0.2, 4, 1.6, KAWARA),
        capsule([0, 0, H + 3.6], [0, 0, H + 5], 0.4, GOLD),
      ];
    },
    gate: (axis, closed) => {
      const out = [];
      for (const a of [-5.2, 5.2]) { const [u, v] = at(axis, a); out.push(cylinder(u, v, 1, 0, 10, LACQ)); }
      out.push(along(axis, -HALF, -6, 1.6, 0, 8, PLASTER), along(axis, 6, HALF, 1.6, 0, 8, PLASTER));
      out.push(along(axis, -6.5, 6.5, 0.8, 8.6, 9.6, LACQ));
      out.push(gable({ axis: axis === 'u' ? 'u' : 'v', a0: -HALF, a1: HALF, hw: 4, zb: 10, rh: 3.4, thick: 1.6, ramp: KAWARA, kind: 'slate' }));
      if (closed) out.push(along(axis, -4.2, 4.2, 0.7, 0, 8.6, DARKWOOD, (q) => ((((axis === 'u' ? q.u : q.v) + 20) % 2.8) < 0.4 ? Math.max(0, q.shade - 1) : q.shade)));
      return out;
    },
  },
  goblin: {
    run: (axis, a0, a1) => {
      const out = stakes(axis, a0, a1, { R: WOOD, r: 1.2, h: 8, jitter: 3, step: 2.3, seed: 5 });
      out.push(along(axis, a0, a1, 1.4, 3, 4, DARKWOOD));
      return out;
    },
    tower: () => {
      const out = [];
      for (const [u, v] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) out.push(pole(u, v, 0, 12, 0.7, WOOD));
      out.push(box(-4.2, 4.2, -4.2, 4.2, 11, 12.2, WOOD), cone(0, 0, 5.2, 12.2, 19, THATCH, null, 1.6));
      out.push(pole(-4, 4.2, 12, 15, 0.4, WOOD), capsule([-4, 4.2, 15.5], [-4, 4.2, 16.2], 1.2, BONE));
      return out;
    },
    gate: (axis, closed) => {
      const out = [...stakes(axis, -HALF, -5.5, { R: WOOD, r: 1.2, h: 8, step: 2.3 }), ...stakes(axis, 5.5, HALF, { R: WOOD, r: 1.2, h: 8, step: 2.3 })];
      for (const a of [-5, 5]) { const [u, v] = at(axis, a); out.push(pole(u, v, 0, 12, 0.8, WOOD), capsule([u, v, 12.4], [u, v, 13], 1.3, BONE)); }
      out.push(along(axis, -5, 5, 0.5, 10.5, 11.3, WOOD));
      if (closed) out.push(...stakes(axis, -4.2, 4.2, { R: DARKWOOD, r: 1, h: 7.5, step: 2, tip: 1.4 }));
      return out;
    },
  },
  orc: {
    run: (axis, a0, a1) => {
      const out = stakes(axis, a0, a1, { R: DARKWOOD, r: 1.4, h: 11, jitter: 1.5, step: 2.7, seed: 8 });
      out.push(along(axis, a0, a1, 1.6, 6.5, 7.5, HIDE));
      // pointes d'os tournées vers l'ennemi (des deux côtés : on ne sait pas d'où il vient)
      for (let a = a0 + 2; a < a1 - 1; a += 5.4) { const [u, v] = at(axis, a, 0); const o = axis === 'u' ? [0, 1] : [1, 0]; out.push(capsule([u, v, 4], [u + o[0] * 4, v + o[1] * 4, 6], 0.45, BONE)); }
      return out;
    },
    tower: () => {
      const out = [];
      for (const [u, v] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]]) out.push(cylinder(u, v, 1.1, 0, 14, DARKWOOD));
      out.push(box(-4.8, 4.8, -4.8, 4.8, 12.5, 14, DARKWOOD, wall('planks', 4.8, 14, { door: null })), pyramid(5.6, 14, 4.5, 1.6, HIDE));
      out.push(capsule([4.8, -1.2, 16], [6.4, -3, 20], 0.6, BONE), capsule([4.8, 1.2, 16], [6.4, 3, 20], 0.6, BONE));
      return out;
    },
    gate: (axis, closed) => {
      const out = [...stakes(axis, -HALF, -5.5, { R: DARKWOOD, r: 1.4, h: 11, step: 2.7 }), ...stakes(axis, 5.5, HALF, { R: DARKWOOD, r: 1.4, h: 11, step: 2.7 })];
      for (const a of [-5, 5]) { const [u, v] = at(axis, a); out.push(cylinder(u, v, 1.3, 0, 13, DARKWOOD)); }
      out.push(along(axis, -6, 6, 0.8, 11, 12.4, DARKWOOD));
      const [u, v] = at(axis, 0); out.push(capsule([u, v, 12.6], [u, v, 13.4], 1.5, BONE)); // crâne au-dessus de l'entrée
      if (closed) out.push(along(axis, -4, 4, 0.9, 0, 10, DARKWOOD, wall('planks', 99, 10, { door: null })));
      return out;
    },
  },
  bear: {
    run: (axis, a0, a1) => {
      const out = stakes(axis, a0, a1, { R: LOGS, r: 1.7, h: 9.5, step: 3.3, tip: 1.6 });
      out.push(along(axis, a0, a1, 1.9, 5.5, 6.6, LOGS));
      return out;
    },
    tower: () => {
      const W = 4.5, H = 13;
      return [
        box(-W, W, -W, W, 0, H, LOGS, wall('logs', W, H, { door: null, windows: [['l', -1.2, 1.2, 8.5, 11], ['r', -1.2, 1.2, 8.5, 11]] })),
        pyramid(W + 1.8, H, 4.5, 1.6, SHINGLE),
        capsule([-1, W + 0.4, H - 1], [-3, W + 0.6, H + 2], 0.35, BONE), capsule([1, W + 0.4, H - 1], [3, W + 0.6, H + 2], 0.35, BONE),
      ];
    },
    gate: (axis, closed) => {
      const out = [...stakes(axis, -HALF, -5.5, { R: LOGS, r: 1.7, h: 9.5, step: 3.3, tip: 1.6 }), ...stakes(axis, 5.5, HALF, { R: LOGS, r: 1.7, h: 9.5, step: 3.3, tip: 1.6 })];
      for (const a of [-5, 5]) { const [u, v] = at(axis, a); out.push(cylinder(u, v, 1.6, 0, 12, LOGS)); }
      out.push(along(axis, -6.4, 6.4, 1.2, 10.5, 12.2, LOGS));
      const [u, v] = at(axis, 0); out.push(capsule([u - (axis === 'u' ? 2.5 : 0), v - (axis === 'v' ? 2.5 : 0), 12.5], [u - (axis === 'u' ? 4.5 : 0), v - (axis === 'v' ? 4.5 : 0), 15.5], 0.4, BONE), capsule([u + (axis === 'u' ? 2.5 : 0), v + (axis === 'v' ? 2.5 : 0), 12.5], [u + (axis === 'u' ? 4.5 : 0), v + (axis === 'v' ? 4.5 : 0), 15.5], 0.4, BONE));
      if (closed) out.push(along(axis, -3.6, 3.6, 1, 0, 10, LOGS, wall('logs', 99, 10, { door: null })));
      return out;
    },
  },
};

// Pan, tour ou porte : o = 'u' | 'v' | 'c0'..'c3' (coin : bit 1 = côté +x, bit 2 = côté +y)
function wallSprite(people, o, gate, closed) {
  const W = WALLS[people] || WALLS.knight;
  if (gate) return solid(W.gate(o, closed));
  if (o === 'u' || o === 'v') return solid(W.run(o, -HALF, HALF));
  const c = +o[1], sx = c & 1 ? 1 : -1, sy = c & 2 ? 1 : -1;
  // les bouts de mur partent vers l'intérieur du village (vers les voisins du coin)
  const ru = sx > 0 ? [-HALF, 0] : [0, HALF], rv = sy > 0 ? [-HALF, 0] : [0, HALF];
  return solid([...W.run('u', ...ru), ...W.run('v', ...rv), ...W.tower()]);
}

// Sprite brut d'un bâtiment : art = 'house_knight' | 'hall_orc' | 'site' | 'wall_orc_u' | 'gatec_bear_v'…
export function buildingSprite(art, v = 0) {
  if (art === 'site') return site();
  const [kind, people, o] = art.split('_');
  if (kind === 'market') return solid(market(people));
  if (kind === 'wall' || kind === 'gate' || kind === 'gatec') return wallSprite(people, o, kind !== 'wall', kind === 'gatec');
  return solid(BUILD[people][kind](v));
}

export const PEOPLES = Object.keys(BUILD);
