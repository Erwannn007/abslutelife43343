// Registre des types d'unités. Ajouter une unité = ajouter une entrée :
//  - model : modèle 3D (render/models/*), cuit en 8 directions
//  - stats : combat et déplacement (distances en tuiles)
// Elle apparaît automatiquement dans la barre d'outils et le HUD.

export const UNIT_TYPES = {
  knight: {
    id: 'knight',
    name: 'Chevalier',
    plural: 'Chevaliers',
    faction: 'kingdom',
    model: 'knight',
    stats: {
      hp: 130, armor: 3, damage: [12, 18], range: 0.75, cooldown: 1.15,
      speed: 1.35, block: 0.22, dodge: 0, mass: 1.3,
    },
  },

  samurai: {
    id: 'samurai',
    name: 'Samouraï',
    plural: 'Samouraïs',
    faction: 'shogunate',
    model: 'samurai',
    stats: {
      hp: 100, armor: 1, damage: [15, 22], range: 0.85, cooldown: 0.9,
      speed: 1.75, block: 0, dodge: 0.18, mass: 1,
    },
  },
};
