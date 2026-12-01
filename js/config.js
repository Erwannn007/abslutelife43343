// Réglages globaux du jeu. Tout ce qui est "équilibrage" ou "taille" vit ici.
export const CONFIG = {
  TILE: 16, // pixels monde par case

  WORLD_SIZES: {
    small:  { label: 'Petit', w: 64,  h: 64 },
    medium: { label: 'Moyen', w: 128, h: 128 },
    large:  { label: 'Grand', w: 256, h: 256 },
  },
  DEFAULT_SIZE: 'medium',

  CAMERA: { minZoom: 1, maxZoom: 8, defaultZoom: 3 },

  TERRAIN: { chunkTiles: 16, cacheSize: 80, buildsPerFrame: 2 },

  GRASS: { tuftsPerTile: 3, lodZoom: 1.7 },

  WIND: {
    angle: 0.35,      // direction des rafales (radians)
    speed: 70,        // vitesse de déplacement des rafales (px/s)
    bandScale: 0.016, // largeur des vagues de vent
    breeze: 0.7,      // petite oscillation permanente
    strength: 2.6,    // amplitude des rafales
  },

  SIM: { step: 1 / 60, maxSteps: 6, speeds: [1, 2, 3] },

  UNITS: { corpseTime: 30, separation: 9, spawnHeight: 30 },

  COLORS: { void: '#0b1310', outline: '#1a1320' },
};
