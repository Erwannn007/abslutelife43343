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

// Chantier commun : poteaux, planches à mi-hauteur, échafaudage.
function site() {
  const W = 6.5, prims = [box(-W, W, -W, W, 0, 0.6, WOOD)];
  for (const [u, v] of [[-W, -W], [W, -W], [-W, W], [W, W]]) prims.push(pole(u, v, 0, 11, 0.6));
  prims.push(box(-W, W, W - 0.6, W, 0, 3.5, WOOD, wall('planks', W, 3.5, { door: null })), box(W - 0.6, W, -W, W, 0, 5, WOOD, wall('planks', W, 5, { door: null })));
  prims.push(capsule([-W, W, 8], [W, W, 8], 0.4, WOOD), capsule([W, -W, 8], [W, W, 8], 0.4, WOOD), capsule([-W, W, 3], [W, W, 9], 0.35, WOOD));
  prims.push(box(-2, 1, -2, 2, 0.6, 2.2, STONE)); // pierres en attente
  return solid(prims);
}

// Sprite brut d'un bâtiment : art = 'house_knight' | 'hall_orc' | 'site'…
export function buildingSprite(art, v = 0) {
  if (art === 'site') return site();
  const [kind, people] = art.split('_');
  return solid(BUILD[people][kind](v));
}

export const PEOPLES = Object.keys(BUILD);
