// Factions. Par défaut, deux factions différentes sont ennemies (mêlée générale).
//  color  : barres de vie ; ink : texte sur parchemin ; banner : rampe de 4 tons du tissu
export const FACTIONS = {
  kingdom:   { id: 'kingdom',   name: 'Royaume',     color: '#4a7be0', ink: '#2a4474', banner: ['#14213c', '#2a4474', '#3d62a0', '#5d88c8'] },
  shogunate: { id: 'shogunate', name: 'Shogunat',    color: '#e0443a', ink: '#8a1626', banner: ['#3a0a10', '#8a1626', '#c42838', '#ec5a5e'] },
  goblins:   { id: 'goblins',   name: 'Horde gobeline', color: '#9cd23a', ink: '#3e5a10', banner: ['#1e2a08', '#3e5a10', '#6a8c1e', '#9cc54a'] },
  orcs:      { id: 'orcs',      name: 'Clan orc',    color: '#e08a2a', ink: '#6a3410', banner: ['#2a1206', '#5a2a0e', '#8a4a1a', '#b8742c'] },
  bears:     { id: 'bears',     name: 'Tribu des ours', color: '#5ac8c8', ink: '#1e5a5e', banner: ['#0e2a2c', '#1e5a5e', '#2e8288', '#5ab4b8'] },
};

// Exceptions futures (alliances) : { 'a|b': true }
const ALLIES = {};

export function areHostile(a, b) {
  if (a === b) return false;
  return !ALLIES[`${a}|${b}`] && !ALLIES[`${b}|${a}`];
}
