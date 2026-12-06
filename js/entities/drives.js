// Les envies de chaque peuple (registre) : ce qui le pousse à s'étendre, à bâtir, à s'armer.
//  expand : envie de fonder des colonies (fréquence, village pas encore plein)
//  build  : ardeur des bâtisseurs (maisons plus tôt, chantiers plus vite)
//  army   : part de l'armée en temps de paix (× ARMY_SHARE)
//  reach  : distance des nouvelles colonies (cases)
//  early  : fonde des colonies avant d'avoir sa grande salle (essaimage)
//  desc   : ce que dit la fiche du royaume
export const DRIVES = {
  knight:  { expand: 1.35, build: 1.2, army: 0.8, reach: [11, 19], early: false, desc: 'Bâtisseurs : villages, routes et colonies' },
  roman:   { expand: 1.7, build: 1.35, army: 1, reach: [11, 20], early: false, desc: 'Expansionnistes : un empire jusqu’aux frontières, routes pavées' },
  ottoman: { expand: 1.45, build: 1.15, army: 1, reach: [11, 20], early: false, desc: 'Conquérants : colonies, commerce et armées' },
  samurai: { expand: 0.95, build: 1.15, army: 1, reach: [10, 16], early: false, desc: 'Attachés à leurs terres : peu de villages, bien gardés' },
  goblin:  { expand: 1.6, build: 0.8, army: 0.9, reach: [9, 15], early: true, desc: 'Grouillants : petits campements qui essaiment' },
  orc:     { expand: 1.1, build: 0.9, army: 1.3, reach: [11, 22], early: true, desc: 'Hordes guerrières : campements de guerre' },
  viking:  { expand: 1.3, build: 1, army: 1.2, reach: [13, 26], early: false, desc: 'Marins et pillards : colonies lointaines, raids par la mer' },
  elf:     { expand: 0.65, build: 1, army: 0.9, reach: [12, 18], early: false, desc: 'Gardiens des forêts : peu de villages, très anciens' },
  dwarf:   { expand: 0.8, build: 1.4, army: 0.9, reach: [10, 16], early: false, desc: 'Bâtisseurs et mineurs : forteresses imprenables' },
  lizard:  { expand: 1.15, build: 0.9, army: 1, reach: [10, 18], early: true, desc: 'Peuple des marais et des rivages' },
  egypt:   { expand: 1.3, build: 1.45, army: 0.9, reach: [11, 19], early: false, desc: 'Grands bâtisseurs : temples et esclaves par milliers' },
  mongol:  { expand: 1.9, build: 0.7, army: 1.4, reach: [14, 28], early: true, desc: 'Horde à cheval : l’expansion la plus rapide du monde' },
  undead:  { expand: 1.2, build: 0.8, army: 1.5, reach: [11, 20], early: false, desc: 'Ne naissent pas : ils relèvent les morts des batailles' },
  demon:   { expand: 0.9, build: 0.8, army: 1.3, reach: [12, 22], early: false, desc: 'Chassent la nuit, se régénèrent, brûlent au soleil' },
  insect:  { expand: 1.8, build: 1.1, army: 1.1, reach: [9, 16], early: true, desc: 'Essaim : la reine pond sans cesse, nids partout' },
  bear:    { expand: 0.6, build: 0.85, army: 0.7, reach: [12, 18], early: false, desc: 'Casaniers : peu de villages, loin les uns des autres' },
};
const DEFAULT = { expand: 1, build: 1, army: 1, reach: [11, 19], early: false, desc: '' };
export const driveOf = (type) => DRIVES[type && (type.id || type)] || DEFAULT;
