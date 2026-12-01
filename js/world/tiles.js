import { fbm, valueNoise, hash2 } from '../core/rng.js';
import { rgba } from '../render/pixel.js';

// Registre des types de sol. Ajouter un biome = ajouter une entrée ici.
// paint(gx, gy) renvoie la couleur [r,g,b,a] d'un pixel monde.

const GRASS = ['#2c5f2e', '#346a32', '#3c7737', '#45833c', '#4f9043', '#5b9d4a'].map(rgba);

export const TILES = [
  {
    id: 0,
    key: 'grass',
    name: 'Herbe',
    tufts: true,
    fallback: '#3c7737',
    paint(gx, gy, lowFreq, midFreq) {
      let v = lowFreq * 0.62 + midFreq * 0.38 + (hash2(gx, gy, 5) - 0.5) * 0.16;
      let i = Math.floor((v - 0.28) / 0.44 * GRASS.length);
      const h = hash2(gx, gy, 9);
      if (h < 0.03) i -= 2;                          // petit trait sombre
      else if (hash2(gx, gy + 1, 9) < 0.03) i -= 1;  // prolonge le trait vers le haut
      else if (h > 0.988) i += 1;                    // reflet clair
      return GRASS[i < 0 ? 0 : i >= GRASS.length ? GRASS.length - 1 : i];
    },
  },
];

export const TILE_BY_KEY = Object.fromEntries(TILES.map((t) => [t.key, t]));

// Bruits partagés par la peinture du terrain.
export const terrainNoise = {
  low: (gx, gy) => fbm(gx * 0.011, gy * 0.011, 3, 3),
  mid: (gx, gy) => valueNoise(gx * 0.07, gy * 0.07, 11),
};
