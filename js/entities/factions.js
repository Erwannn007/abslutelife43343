// Factions. Par défaut, deux factions différentes sont ennemies.
export const FACTIONS = {
  kingdom:   { id: 'kingdom',   name: 'Royaume',  color: '#4a7be0' },
  shogunate: { id: 'shogunate', name: 'Shogunat', color: '#e0443a' },
};

// Exceptions futures (alliances) : { 'a|b': true }
const ALLIES = {};

export function areHostile(a, b) {
  if (a === b) return false;
  return !ALLIES[`${a}|${b}`] && !ALLIES[`${b}|${a}`];
}
