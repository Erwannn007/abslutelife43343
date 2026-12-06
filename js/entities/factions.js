// Factions. Par défaut, deux factions différentes sont ennemies (mêlée générale).
//  color  : barres de vie ; ink : texte sur parchemin ; banner : rampe de 4 tons du tissu
export const FACTIONS = {
  kingdom:   { id: 'kingdom',   name: 'Royaume',     color: '#4a7be0', ink: '#2a4474', banner: ['#14213c', '#2a4474', '#3d62a0', '#5d88c8'] },
  shogunate: { id: 'shogunate', name: 'Shogunat',    color: '#e0443a', ink: '#8a1626', banner: ['#3a0a10', '#8a1626', '#c42838', '#ec5a5e'] },
  goblins:   { id: 'goblins',   name: 'Horde gobeline', color: '#9cd23a', ink: '#3e5a10', banner: ['#1e2a08', '#3e5a10', '#6a8c1e', '#9cc54a'] },
  orcs:      { id: 'orcs',      name: 'Clan orc',    color: '#e08a2a', ink: '#6a3410', banner: ['#2a1206', '#5a2a0e', '#8a4a1a', '#b8742c'] },
  rome:      { id: 'rome',      name: 'Empire romain', color: '#b05ad8', ink: '#4a1a64', banner: ['#240c34', '#4a1a64', '#723096', '#9c58c0'] },
  ottomans:  { id: 'ottomans',  name: 'Empire ottoman', color: '#36c070', ink: '#145a32', banner: ['#0a2a18', '#145a32', '#1e8a4a', '#46b46a'] },
  bears:     { id: 'bears',     name: 'Tribu des ours', color: '#5ac8c8', ink: '#1e5a5e', banner: ['#0e2a2c', '#1e5a5e', '#2e8288', '#5ab4b8'] },
  vikings:   { id: 'vikings',   name: 'Peuple du Nord', color: '#6a9ad0', ink: '#223a5a', banner: ['#101c2c', '#223a5a', '#3a5e88', '#6a8ab8'] },
  elves:     { id: 'elves',     name: 'Bosquet elfique', color: '#7ad890', ink: '#1e5a32', banner: ['#0c2a16', '#1e5a32', '#368a4e', '#62b874'] },
  dwarves:   { id: 'dwarves',   name: 'Royaume nain', color: '#d0a050', ink: '#5a3a10', banner: ['#2a1a06', '#5a3a10', '#8a5e1e', '#b88a3a'] },
  lizards:   { id: 'lizards',   name: 'Marais sauriens', color: '#40c0a0', ink: '#14503e', banner: ['#08241c', '#14503e', '#22806a', '#4aae94'] },
  egypt:     { id: 'egypt',     name: 'Royaume du Nil', color: '#e8c848', ink: '#6a5410', banner: ['#2e2406', '#6a5410', '#a8861e', '#dcb840'] },
  mongols:   { id: 'mongols',   name: 'Horde des steppes', color: '#e07a5a', ink: '#6a2a18', banner: ['#2c100a', '#6a2a18', '#a2482c', '#d0744e'] },
  undead:    { id: 'undead',    name: 'Légion des morts', color: '#a0b8a8', ink: '#2e3e34', banner: ['#101814', '#2e3e34', '#4e6656', '#7e968a'] },
  demons:    { id: 'demons',    name: 'Démons de la nuit', color: '#d84a6a', ink: '#5a0e24', banner: ['#200410', '#5a0e24', '#8e1a3a', '#c43a5e'] },
  insects:   { id: 'insects',   name: 'Essaim chimère', color: '#b0a040', ink: '#4a4210', banner: ['#1c1a06', '#4a4210', '#7a6e1c', '#a8983a'] },
};

// Exceptions futures (alliances) : { 'a|b': true }
const ALLIES = {};

export function areHostile(a, b) {
  if (a === b) return false;
  return !ALLIES[`${a}|${b}`] && !ALLIES[`${b}|${a}`];
}
