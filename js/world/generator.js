import { World } from './World.js';
import { TILE_BY_KEY as T, MAX_LEVEL } from './tiles.js';
import { OBJ } from './objects.js';
import { fbm, hash2 } from '../core/rng.js';
import { europeRelief } from './europe.js';

// Génération du monde, passe par passe (comme un continent de WorldBox) :
//  1. relief : altitude + humidité → mer, plages, plaines, forêts, collines, montagnes
//  2. ressources : arbres, buissons, baies, rochers, filons de fer et d'or
const PASSES = [
  function relief(world, kind) {
    const { w, h, seed } = world;
    if (kind === 'flat' || kind === 'ocean') return blank(world, kind);
    if (kind === 'europe') return europeRelief(world);
    const isl = kind === 'islands';
    const sc = 0.045 * Math.sqrt(64 / Math.max(48, w)) * (isl ? 2 : 1.4);
    // archipel : des îles autour de centres tirés au hasard, de tailles diverses
    const isles = [];
    if (isl) {
      const n = 6 + Math.round(w / 20);
      for (let k = 0; k < n * 4 && isles.length < n; k++) {
        const x = (0.12 + 0.76 * hash2(k, 1, seed)) * w, y = (0.12 + 0.76 * hash2(k, 2, seed)) * h;
        const r = w * (0.08 + 0.1 * hash2(k, 3, seed));
        if (isles.every((o) => Math.hypot(o.x - x, o.y - y) > (o.r + r) * 0.95)) isles.push({ x, y, r });
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // un continent : les bords plongent dans la mer
        const nx = (x / w) * 2 - 1, ny = (y / h) * 2 - 1;
        const fall = Math.pow(Math.max(Math.abs(nx), Math.abs(ny)), 3.5) * 0.5;
        let e;
        if (isl) {
          let bump = 0;
          for (const o of isles) bump = Math.max(bump, 1 - Math.hypot(x - o.x, y - o.y) / o.r);
          e = 0.2 + bump * 0.5 + (fbm(x * sc, y * sc, seed, 4) - 0.5) * 0.45;
        } else e = fbm(x * sc, y * sc, seed, 4) * 1.15 - fall + 0.05;
        const m = fbm(x * sc * 1.3 + 50, y * sc * 1.3, seed + 7, 3);
        let t, lv;
        if (e < 0.3) { t = T.deep; lv = 0; }
        else if (e < 0.37) { t = T.water; lv = 0; }
        else if (e < 0.41) { t = T.sand; lv = 1; }
        else if (e < 0.74) {
          lv = e < 0.52 ? 1 : e < 0.63 ? 2 : 3;
          t = m > 0.56 ? T.forest : m < 0.4 ? T.meadow : T.grass;
        } else { t = T.stone; lv = Math.min(MAX_LEVEL, e < 0.8 ? 3 : 4); }
        world.setTile(x, y, t.id);
        world.levels[y * w + x] = lv;
      }
    }
  },

  function resources(world, kind) {
    if (kind === 'flat' || kind === 'ocean') return; // monde vierge : à toi de le remplir
    const { w, h, seed } = world;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, t = world.tiles[i], r = hash2(x, y, seed + 11), r2 = hash2(x, y, seed + 12);
        const lv = world.levels[i];
        let o = 0;
        if (t === T.forest.id) {
          if (r < 0.42) o = lv >= 3 || r2 < 0.35 ? OBJ.pine : OBJ.oak;
          else if (r < 0.5) o = r2 < 0.5 ? OBJ.berries : OBJ.bush;
        } else if (t === T.grass.id || t === T.meadow.id) {
          if (r < 0.035) o = lv >= 3 ? OBJ.pine : OBJ.oak;
          else if (r < 0.06) o = OBJ.bush;
          else if (r < 0.075) o = OBJ.berries;
          else if (r < 0.085) o = OBJ.rock;
          else if (r < 0.1) o = OBJ.pebble;
        } else if (t === T.stone.id) {
          if (r < 0.16) o = OBJ.rock;
          else if (r < 0.22) o = OBJ.iron;
          else if (r < 0.24) o = OBJ.gold;
          else if (r < 0.3) o = OBJ.pebble;
          else if (r < 0.33) o = OBJ.pine;
        } else if (t === T.sand.id) {
          if (r < 0.04) o = OBJ.pebble;
        }
        if (o) world.setObj(x, y, o);
      }
    }
  },
];

// Monde vierge (à modeler soi-même avec l'onglet Terrain) : une plaine d'herbe entourée
// d'une bande de mer, ou l'océan seul.
function blank(world, kind) {
  const { w, h } = world;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.min(x, y, w - 1 - x, h - 1 - y);
    const t = kind === 'ocean' || d < 2 ? T.deep : d < 3 ? T.water : d < 4 ? T.sand : T.grass;
    world.setTile(x, y, t.id);
    world.levels[y * w + x] = t.liquid ? 0 : 1;
  }
}

// Types de monde proposés au menu (registre).
export const WORLD_KINDS = {
  continent: { label: 'Continent' },
  islands: { label: 'Archipel' },
  flat: { label: 'Plaine vierge', blank: true },
  ocean: { label: 'Océan vierge', blank: true },
  // carte réelle : seulement en moyen et en immense (côté du monde propre à chaque taille,
  // l'Europe tient dans le losange iso et les coins montrent ce qui l'entoure)
  europe: { label: 'Europe', sizes: { medium: 150, huge: 400 } },
};

export function generateWorld(w, h, seed = (Math.random() * 1e9) | 0, kind = 'continent') {
  const world = new World(w, h, seed);
  world.kind = kind;
  for (const pass of PASSES) pass(world, kind);
  return world;
}
