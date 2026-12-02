// Registre des types d'unités. Ajouter une unité = ajouter une entrée :
//  - model  : modèle 3D (render/models/*) avec ses 5 apparences (looks)
//  - stats  : stats de base au niveau 1 (distances en tuiles)
//  - levels : titre et coups disponibles pour chaque niveau (systems/moves.js)
//  - names  : noms tirés au hasard pour chaque soldat
// Elle apparaît automatiquement dans la barre d'outils et le HUD.

// Expérience totale pour atteindre chaque niveau.
export const LEVEL_XP = [0, 60, 160, 320, 560, 900, 1350, 1950];
export const MAX_LEVEL = 8;

// Gains de stats par niveau (index = niveau - 1).
export const LEVEL_BONUS = {
  hp:     [1, 1.2, 1.45, 1.75, 2.1, 2.5, 3, 3.6],
  damage: [1, 1.15, 1.35, 1.6, 1.9, 2.2, 2.6, 3.1],
  armor:  [0, 1, 2, 3, 5, 6, 8, 10],
  speed:  [1, 1.03, 1.06, 1.1, 1.15, 1.18, 1.22, 1.26],
  cooldown: [1, 0.95, 0.9, 0.85, 0.8, 0.77, 0.74, 0.7],
};

export const UNIT_TYPES = {
  knight: {
    id: 'knight',
    name: 'Chevalier',
    plural: 'Chevaliers',
    faction: 'kingdom',
    model: 'knight',
    stats: { hp: 110, armor: 2, damage: [11, 16], range: 0.75, cooldown: 1.15, speed: 1.35, block: 0.2, dodge: 0, mass: 1.3 },
    levels: [
      { title: 'Écuyer', moves: ['slash'] },
      { title: "Homme d'armes", moves: ['slash', 'slash2'] },
      { title: 'Chevalier', moves: ['slash', 'slash2', 'combo'] },
      { title: "Chevalier d'élite", moves: ['slash', 'slash2', 'combo', 'spin'] },
      { title: 'Paladin', moves: ['slash', 'slash2', 'combo', 'spin', 'smite'] },
      { title: 'Seigneur de guerre', moves: ['slash', 'slash2', 'combo', 'spin', 'smite', 'charge'] },
      { title: 'Champion royal', moves: ['slash', 'slash2', 'combo', 'spin', 'smite', 'charge', 'rally'] },
      { title: 'Roi légendaire', moves: ['slash', 'slash2', 'combo', 'spin', 'charge', 'rally', 'judgement'] },
    ],
    names: ['Gauvain', 'Perceval', 'Lancelot', 'Tristan', 'Bohort', 'Yvain', 'Galaad', 'Roland', 'Godefroy', 'Baudouin',
      'Thibaut', 'Amaury', 'Enguerrand', 'Hugues', 'Raoul', 'Bertrand', 'Geoffroy', 'Aymeric', 'Olivier', 'Arnaud'],
  },

  samurai: {
    id: 'samurai',
    name: 'Samouraï',
    plural: 'Samouraïs',
    faction: 'shogunate',
    model: 'samurai',
    stats: { hp: 90, armor: 1, damage: [14, 20], range: 0.85, cooldown: 0.9, speed: 1.75, block: 0, dodge: 0.16, mass: 1 },
    levels: [
      { title: 'Ashigaru', moves: ['slash'] },
      { title: 'Samouraï', moves: ['slash', 'slash2'] },
      { title: "Samouraï d'honneur", moves: ['slash', 'slash2', 'combo'] },
      { title: 'Hatamoto', moves: ['slash', 'slash2', 'combo', 'spin'] },
      { title: 'Daimyo', moves: ['slash', 'slash2', 'combo', 'spin', 'iai'] },
      { title: 'Shogun', moves: ['slash', 'slash2', 'combo', 'spin', 'iai', 'flurry'] },
      { title: 'Kensei', moves: ['slash', 'slash2', 'combo', 'iai', 'flurry', 'tempest'] },
      { title: 'Oni', moves: ['slash', 'slash2', 'combo', 'iai', 'flurry', 'tempest', 'oni'] },
    ],
    names: ['Musashi', 'Kenshin', 'Masamune', 'Yukimura', 'Tadakatsu', 'Hanzo', 'Shingen', 'Kojiro', 'Nobunaga', 'Ieyasu',
      'Hideyoshi', 'Kagetora', 'Munenori', 'Takeda', 'Ujiyasu', 'Motonari', 'Yoshitsune', 'Benkei', 'Ittosai', 'Sanada'],
  },
};

// Stats réelles d'un soldat à un niveau donné.
export function statsAt(type, level) {
  const b = type.stats, i = level - 1;
  return {
    ...b,
    hp: Math.round(b.hp * LEVEL_BONUS.hp[i]),
    damage: [b.damage[0] * LEVEL_BONUS.damage[i], b.damage[1] * LEVEL_BONUS.damage[i]],
    armor: b.armor + LEVEL_BONUS.armor[i],
    speed: b.speed * LEVEL_BONUS.speed[i],
    cooldown: b.cooldown * LEVEL_BONUS.cooldown[i],
  };
}
