import { World } from './World.js';
import { TILE_BY_KEY as T, MAX_LEVEL } from './tiles.js';
import { OBJ } from './objects.js';
import { fbm, hash2 } from '../core/rng.js';

// Génération du monde, passe par passe (comme un continent de WorldBox) :
//  1. relief : altitude + humidité → mer, plages, plaines, forêts, collines, montagnes
//  2. ressources : arbres, buissons, baies, rochers, filons de fer et d'or
const PASSES = [
  function relief(world) {
    const { w, h, seed } = world;
    const sc = 0.045 * Math.sqrt(64 / Math.max(48, w)) * 1.4;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // un continent : les bords plongent dans la mer
        const nx = (x / w) * 2 - 1, ny = (y / h) * 2 - 1;
        const fall = Math.pow(Math.max(Math.abs(nx), Math.abs(ny)), 3.5) * 0.5;
        const e = fbm(x * sc, y * sc, seed, 4) * 1.15 - fall + 0.05;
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

  function resources(world) {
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

export function generateWorld(w, h, seed = (Math.random() * 1e9) | 0) {
  const world = new World(w, h, seed);
  for (const pass of PASSES) pass(world);
  return world;
}
