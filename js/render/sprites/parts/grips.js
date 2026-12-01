import { DIR } from '../../../core/dirs.js';

// Positions de la main d'arme + angle de la lame (degrés, 0 = droite, -90 = haut)
// pour chaque phase du coup : 0 repos, 1 lever, 2 armer, 3 frapper, 4 accompagner.
// Valeurs relatives à l'épaule de l'arme. UP = miroir de DOWN.
const K = (hx, hy, a) => ({ hx, hy, a });

export const GRIPS = {
  oneHand: {
    [DIR.DOWN]:  [K(0, 5, -105), K(0, 1, -125), K(1, -4, -150), K(5, 4, 45), K(5, 6, 85)],
    [DIR.RIGHT]: [K(2, 5, -55), K(0, 2, -100), K(-2, -3, -160), K(5, 3, 30), K(4, 6, 70)],
  },
  twoHand: {
    [DIR.DOWN]:  [K(4, 5, -45), K(3, 1, -70), K(3, -5, -120), K(6, 4, 50), K(6, 6, 100)],
    [DIR.RIGHT]: [K(3, 4, -35), K(1, 0, -90), K(-1, -4, -150), K(5, 3, 25), K(4, 5, 70)],
  },
};

export function gripAt(style, d, s) {
  const up = d === DIR.UP;
  const tbl = GRIPS[style][up ? DIR.DOWN : d];
  s = Math.max(0, Math.min(4, s));
  const i = Math.floor(s), j = Math.min(4, i + 1), f = s - i;
  const A = tbl[i], B = tbl[j];
  let hx = A.hx + (B.hx - A.hx) * f;
  const hy = A.hy + (B.hy - A.hy) * f;
  let a = A.a + (B.a - A.a) * f;
  if (up) { hx = -hx; a = 180 - a; }
  return { hx: Math.round(hx), hy: Math.round(hy), a };
}
