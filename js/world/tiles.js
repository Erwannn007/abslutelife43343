import { ramp } from '../render/raster.js';

// Registre des types de sol (rampes de 4 tons, charte BRAINLESS).
// Ajouter un biome = ajouter une entrée : dessus, flanc, herbe, eau, marche-t-on dessus ?
const DIRT = ramp('#4a2f1c', '#62402a', '#7a5233', '#8e6440');
const SANDSIDE = ramp('#8f7444', '#a88b52', '#c2a364', '#d4b97c');
const STONESIDE = ramp('#3f434b', '#575b64', '#6c717b', '#82878f');

export const TILES = [
  { id: 0, key: 'grass', name: 'Herbe', top: ramp('#4b8a35', '#5c9e3f', '#73b84d', '#8fd162'), side: DIRT, grassy: true, tufts: 0.3, walk: true },
  { id: 1, key: 'meadow', name: 'Prairie', top: ramp('#5c9e3f', '#6fb34a', '#86c75a', '#a3d96f'), side: DIRT, grassy: true, tufts: 0.45, walk: true },
  { id: 2, key: 'water', name: 'Eau', top: ramp('#1f4f86', '#2a66a6', '#3f86c6', '#8cc6ee'), liquid: true },
  { id: 3, key: 'deep', name: 'Eau profonde', top: ramp('#163a6a', '#1d4b82', '#2c64a3', '#6fa9dc'), liquid: true },
  { id: 4, key: 'sand', name: 'Sable', top: ramp('#c9b06c', '#dfc98a', '#ecdca2', '#f6ebbf'), side: SANDSIDE, walk: true },
  { id: 5, key: 'forest', name: 'Forêt', top: ramp('#2f6329', '#3c7533', '#4f9142', '#68a854'), side: DIRT, grassy: true, tufts: 0.35, dark: true, walk: true },
  { id: 6, key: 'stone', name: 'Roche', top: ramp('#6f747f', '#878c96', '#9ea3ac', '#b8bcc4'), side: STONESIDE, walk: true },
];

export const TILE_BY_KEY = Object.fromEntries(TILES.map((t) => [t.key, t]));
export const MAX_LEVEL = 4; // hauteur maximale du relief (1 marche = 8 px)
