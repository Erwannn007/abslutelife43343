// Réglages du joueur, gardés sur l'appareil (localStorage) et valables pour toutes les parties.
//  seasons  : false → toujours l'été ; dayNight : false → toujours le plein jour
//  flat     : true → sprites plats (une vue de profil, render/flat/) ; false → modèles détaillés
//  chibi    : avec flat, troisième style : chibis à grosse tête (render/flat/chibiArt.js)
//  heralds  : false → pas d'annonces des grands événements (ils restent dans la chronique)
const KEY = 'absolutelife.prefs';
const DEFAULTS = { seasons: true, dayNight: true, flat: true, chibi: false, heralds: true };

export const prefs = (() => {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
})();

// style des sprites : 'flat' (plats), 'chibi' (chibis) ou 'detailed' (modèles détaillés)
export const spriteStyle = () => (!prefs.flat ? 'detailed' : prefs.chibi ? 'chibi' : 'flat');
export function setSpriteStyle(st) {
  prefs.flat = st !== 'detailed'; prefs.chibi = st === 'chibi';
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* stockage indisponible */ }
}

export function setPref(key, value) {
  prefs[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* stockage indisponible */ }
}
