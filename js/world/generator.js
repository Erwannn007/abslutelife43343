import { World } from './World.js';
import { TILE_BY_KEY } from './tiles.js';
import { fbm } from '../core/rng.js';

// Génération du monde, passe par passe. Pour l'instant : une grande prairie
// (herbe + plaques de prairie plus claire). Plus tard : biomes, eau, relief…
const PASSES = [
  function meadows(world) {
    const g = TILE_BY_KEY.grass.id, m = TILE_BY_KEY.meadow.id;
    for (let y = 0; y < world.h; y++) {
      for (let x = 0; x < world.w; x++) {
        world.setTile(x, y, fbm(x * 0.07, y * 0.07, world.seed, 3) > 0.56 ? m : g);
      }
    }
  },
];

export function generateWorld(w, h, seed = (Math.random() * 1e9) | 0) {
  const world = new World(w, h, seed);
  for (const pass of PASSES) pass(world);
  return world;
}
