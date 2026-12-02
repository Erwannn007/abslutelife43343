import { ramp } from '../render/raster.js';

// Registre des types de sol (rampes de 4 tons, charte BRAINLESS).
// Ajouter un biome = ajouter une entrée (dessus, flanc, herbe ou non).
const DIRT = ramp('#4a2f1c', '#62402a', '#7a5233', '#8e6440');

export const TILES = [
  { id: 0, key: 'grass', name: 'Herbe', top: ramp('#4b8a35', '#5c9e3f', '#73b84d', '#8fd162'), side: DIRT, grassy: true, tufts: 0.55 },
  { id: 1, key: 'meadow', name: 'Prairie', top: ramp('#5c9e3f', '#6fb34a', '#86c75a', '#a3d96f'), side: DIRT, grassy: true, tufts: 0.75 },
];

export const TILE_BY_KEY = Object.fromEntries(TILES.map((t) => [t.key, t]));
