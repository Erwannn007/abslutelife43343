// Tenue de l'arme en 3D pour chaque phase du coup :
// 0 repos, 1 lever, 2 armer (derrière), 3 frapper (balayage devant), 4 accompagner.
//  az   : position de la main autour du corps (degrés, relatif au regard, + = côté droit du perso)
//  dist : éloignement de la main ; h : hauteur de la main
//  bAz  : direction de la lame (relative au regard) ; el : élévation de la lame
// Les mêmes valeurs servent pour toutes les directions (la projection fait le reste).
const K = (az, dist, h, bAz, el) => ({ az, dist, h, bAz, el });

export const GRIPS = {
  oneHand: [
    K(70, 5, 0, 25, 50),
    K(100, 5, 3, 95, 65),
    K(125, 5, 4, 155, 30),
    K(15, 6, 1, -45, -5),
    K(-35, 5, 0, -100, -20),
  ],
  twoHand: [
    K(25, 5, 0, 10, 40),
    K(45, 4, 3, 60, 70),
    K(75, 4, 5, 135, 40),
    K(-5, 6, 1, -55, -5),
    K(-40, 5, 0, -110, -20),
  ],
};

export function gripAt(style, s) {
  const tbl = GRIPS[style];
  s = Math.max(0, Math.min(4, s));
  const i = Math.floor(s), j = Math.min(4, i + 1), f = s - i;
  const A = tbl[i], B = tbl[j], L = (k) => A[k] + (B[k] - A[k]) * f;
  return { az: L('az'), dist: L('dist'), h: L('h'), bAz: L('bAz'), el: L('el') };
}
