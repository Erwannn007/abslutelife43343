import { World } from './World.js';
import { TILE_BY_KEY } from './tiles.js';

// Génération du monde. Pour l'instant : une grande prairie.
// Plus tard : biomes, eau, montagnes… (chaque étape = une fonction de passe).
const PASSES = [
  function fillGrass(world) { world.tiles.fill(TILE_BY_KEY.grass.id); },
];

export function generateWorld(w, h, seed = (Math.random() * 1e9) | 0) {
  const world = new World(w, h, seed);
  for (const pass of PASSES) pass(world);
  return world;
}
