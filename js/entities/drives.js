// Les envies de chaque peuple (registre) : ce qui le pousse à s'étendre, à bâtir, à s'armer.
//  expand : envie de fonder des colonies (fréquence, village pas encore plein)
//  build  : ardeur des bâtisseurs (maisons plus tôt, chantiers plus vite)
//  army   : part de l'armée en temps de paix (× ARMY_SHARE)
//  reach  : distance des nouvelles colonies (cases)
//  max    : nombre de colonies au plus dans un royaume
//  early  : fonde des colonies avant d'avoir sa grande salle (essaimage)
//  desc   : ce que dit la fiche du royaume
export const DRIVES = {
  knight:  { expand: 1.35, build: 1.2, army: 0.8, reach: [11, 19], max: 14, early: false, desc: 'Bâtisseurs : villages, routes et colonies' },
  roman:   { expand: 1.7, build: 1.35, army: 1, reach: [11, 20], max: 20, early: false, desc: 'Expansionnistes : colonies partout, routes pavées' },
  ottoman: { expand: 1.45, build: 1.15, army: 1, reach: [11, 20], max: 16, early: false, desc: 'Conquérants : colonies, commerce et armées' },
  samurai: { expand: 0.95, build: 1.15, army: 1, reach: [10, 16], max: 10, early: false, desc: 'Attachés à leurs terres : peu de villages, bien gardés' },
  goblin:  { expand: 1.6, build: 0.8, army: 0.9, reach: [9, 15], max: 16, early: true, desc: 'Grouillants : petits campements qui essaiment' },
  orc:     { expand: 1.1, build: 0.9, army: 1.3, reach: [11, 22], max: 10, early: true, desc: 'Hordes guerrières : campements de guerre' },
  bear:    { expand: 0.6, build: 0.85, army: 0.7, reach: [12, 18], max: 6, early: false, desc: 'Casaniers : peu de villages, loin les uns des autres' },
};
const DEFAULT = { expand: 1, build: 1, army: 1, reach: [11, 19], max: 10, early: false, desc: '' };
export const driveOf = (type) => DRIVES[type && (type.id || type)] || DEFAULT;
