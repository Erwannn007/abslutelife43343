// Registre des types d'unités. Ajouter une unité = ajouter une entrée :
//  - stats : combat et déplacement
//  - look  : pièces du sprite (voir render/sprites/parts/*) + palette
// Elle apparaît automatiquement dans la barre d'outils.

export const UNIT_TYPES = {
  knight: {
    id: 'knight',
    name: 'Chevalier',
    plural: 'Chevaliers',
    faction: 'kingdom',
    stats: {
      hp: 130, armor: 3, damage: [12, 18], range: 12, cooldown: 1.15,
      speed: 26, block: 0.22, dodge: 0, mass: 1.3,
    },
    look: {
      head: 'greathelm', torso: 'tabard', legs: 'greaves',
      weapon: 'longsword', grip: 'oneHand', offhand: 'shield', back: null,
      palette: {
        skin: '#e8b796', skinShade: '#c48c6e',
        armor: '#c3c9d6', armorLight: '#eef1f7', armorShade: '#8890a3', armorDark: '#585e72',
        tabard: '#2e5cb8', tabardShade: '#1f3f80', trim: '#f0c64a', belt: '#5b3a24',
        plume: '#d8343a', plumeShade: '#962027',
        legs: '#9aa1b2', legsShade: '#6a7084', boots: '#3d3442',
        sleeve: '#a9b0c0', glove: '#6b7186',
        shield: '#2e5cb8', shieldShade: '#1f3f80', shieldRim: '#c9ced9', shieldEmblem: '#f0c64a', shieldBack: '#6b4a2f',
      },
    },
  },

  samurai: {
    id: 'samurai',
    name: 'Samouraï',
    plural: 'Samouraïs',
    faction: 'shogunate',
    stats: {
      hp: 100, armor: 1, damage: [15, 22], range: 14, cooldown: 0.9,
      speed: 34, block: 0, dodge: 0.18, mass: 1,
    },
    look: {
      head: 'kabuto', torso: 'lamellar', legs: 'hakama',
      weapon: 'katana', grip: 'twoHand', offhand: null, back: 'banner',
      palette: {
        skin: '#eab48a', skinShade: '#c98d66',
        armor: '#b8262f', armorLight: '#de4a4f', armorShade: '#7c1a22', armorDark: '#2c2230',
        lace: '#e9c25a', helm: '#2c2230', helmLight: '#54465e', trim: '#e9b93a', obi: '#d8c79a',
        legs: '#2f3557', legsShade: '#1f233c', boots: '#c9b48a',
        sleeve: '#2c2230', glove: '#3a2e40',
        banner: '#f1ece0', bannerShade: '#cfc8b6', bannerEmblem: '#c2262e', pole: '#3a2a1a',
      },
    },
  },
};
