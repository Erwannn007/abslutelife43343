// Réglages globaux du jeu. Tout ce qui est "équilibrage" ou "taille" vit ici.
export const CONFIG = {
  WORLD_SIZES: {
    small:  { label: 'Petit', w: 48,  h: 48 },
    medium: { label: 'Moyen', w: 96,  h: 96 },
    large:  { label: 'Grand', w: 160, h: 160 },
    huge:   { label: 'Immense', w: 280, h: 280 },
  },
  DEFAULT_SIZE: 'medium',

  // Zoom = pixels écran (CSS) par pixel de jeu, relatif à la plus petite dimension de l'écran :
  // par défaut on voit ~260 pixels de jeu (comme BRAINLESS ~240).
  CAMERA: { viewDefault: 260, viewMin: 1100, viewMax: 90 },

  TERRAIN: { cacheSize: 220, buildsPerFrame: 3 },

  GRASS: { maxPixels: 900000 }, // au-delà (très dézoomé), on ne dessine plus les touffes

  WIND: {
    angle: 0.35,      // direction des rafales (radians)
    speed: 90,        // vitesse de déplacement des rafales (px/s)
    bandScale: 0.012, // largeur des vagues de vent
    breeze: 0.7,      // petite oscillation permanente
    strength: 2.6,    // amplitude des rafales
  },

  SIM: { step: 1 / 60, maxSteps: 6, speeds: [1, 2, 3] },

  // habitants du monde au-delà desquels les naissances ralentissent (iPhone) ; les colonies
  // partent alors de villages plus petits : la carte se remplit quand même jusqu'aux frontières
  POP_BUDGET: 1100,

  UNITS: { corpseTime: 40, separation: 0.42, spawnHeight: 40 },

  COLORS: { void: '#0b1310' },
};
