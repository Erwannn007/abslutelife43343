// Réglages du joueur, gardés sur l'appareil (localStorage) et valables pour toutes les parties.
//  seasons  : false → toujours l'été ; dayNight : false → toujours le plein jour
//  flat     : true → sprites plats (une vue de profil, render/flat/) ; false → modèles détaillés
const KEY = 'absolutelife.prefs';
const DEFAULTS = { seasons: true, dayNight: true, flat: true };

export const prefs = (() => {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
})();

export function setPref(key, value) {
  prefs[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* stockage indisponible */ }
}
